import { Injectable } from '@nestjs/common';
import type { Section } from '../../generated/prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { formatDate, parseDate } from '../../core/common/dates';
import { AppError } from '../../core/common/errors/app-error';
import { ErrorCode } from '../../core/common/errors/error-code.enum';
import { forbidden, invalid } from '../../core/common/errors/errors';
import type { AuthUser } from '../../core/common/types/auth-user';
import { today } from '../../core/common/week';
import { ClientRequestService } from '../../core/idempotency/client-request.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ProbationGate } from '../../core/probation/probation-gate';
import { ApprovalService } from '../../core/approvals/approval.service';
import { isSuperAdmin } from '../../core/rbac/actor';
import type { Scope } from '../../core/rbac/scope/scope';
import { WorkingDayService } from '../school-day/working-day.service';
import type {
  EntryInputDto,
  SaveRegisterDto,
  SubmitRegisterDto,
} from './dto/register-input.dto';
import type { RegisterDto } from './dto/register.dto';
import { AbsenceNotifier } from './absence-notifier';
import { RegisterAccessService } from './register-access.service';
import { RegisterLockPolicy } from './register-lock';
import {
  RegisterSubmitAction,
  REGISTER_SUBMIT_ACTION,
  type RegisterSubmitPayload,
} from './register-submit.action';
import { RegisterViewService } from './register-view.service';
import { RegisterWriter } from './register-writer';
import { RegistersRepository } from './registers.repository';
import { correctionApprover } from './corrections/correction-approver';
import { LATE_REGISTER_ENTITY } from './corrections/late-register-approval.handler';
import type { RegisterAction } from './register-state';

/** Student attendance registers: draft (H)(X)(O), submit (P)(X)(O). */
@Injectable()
export class RegistersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RegisterAccessService,
    private readonly view: RegisterViewService,
    private readonly writer: RegisterWriter,
    private readonly submitAction: RegisterSubmitAction,
    private readonly gate: ProbationGate,
    private readonly requests: ClientRequestService,
    private readonly workingDays: WorkingDayService,
    private readonly audit: AuditService,
    private readonly lock: RegisterLockPolicy,
    private readonly absences: AbsenceNotifier,
    private readonly repository: RegistersRepository,
    private readonly approvals: ApprovalService,
  ) {}

  async get(scope: Scope, sectionId: string, date: string) {
    const section = await this.access.readable(scope, sectionId);
    return this.view.build(section, parseDate(date));
  }

  async save(
    user: AuthUser,
    scope: Scope,
    dto: SaveRegisterDto,
  ): Promise<RegisterDto> {
    const key = this.key(user, dto.clientRequestId, 'attendance.save');
    const actor = await this.access.writer(user, scope, dto.sectionId);
    const date = await this.checkDate(actor.section, dto.date);
    if ((await this.requests.seen(key)) !== undefined)
      return this.view.build(actor.section, date);
    const result = await this.write(actor, date, dto.entries, 'SAVE_DRAFT', {
      user,
      key,
    });
    if (result.filledStudentIds) {
      await this.filled(actor.section, result.registerId, result);
      return this.view.build(actor.section, date);
    }
    this.stage(actor.section, result.registerId, 'attendance.save_draft', {
      entries: dto.entries.length,
      onBehalfOfStaffId: actor.onBehalfOfStaffId,
    });
    return this.view.build(actor.section, date);
  }

  async submit(
    user: AuthUser,
    scope: Scope,
    dto: SubmitRegisterDto,
  ): Promise<RegisterDto> {
    const key = this.key(user, dto.clientRequestId, 'attendance.submit');
    const actor = await this.access.writer(user, scope, dto.sectionId);
    if (actor.helper) throw forbidden('Helpers cannot submit attendance');
    const date = await this.checkDate(actor.section, dto.date);
    if ((await this.requests.seen(key)) !== undefined)
      return this.view.build(actor.section, date);
    const written = await this.write(actor, date, dto.entries ?? [], 'SUBMIT', {
      user,
      key,
    });
    const { registerId } = written;
    if (written.filledStudentIds) {
      await this.filled(actor.section, registerId, written);
      return this.view.build(actor.section, date);
    }
    const payload: RegisterSubmitPayload = {
      registerId,
      userId: user.id,
      onBehalfOfStaffId: actor.onBehalfOfStaffId,
    };
    // A past day first submitted after its lock: the marks reach parents
    // (absence notices) and the record only once approved, like a correction.
    if (date < today() && !isSuperAdmin(user)) {
      const approvalId = await this.holdLate(
        user,
        actor.section,
        date,
        payload,
      );
      this.stage(actor.section, registerId, 'attendance.submit_request', {
        result: 'PENDING_REVIEW',
        late: true,
        approvalId,
      });
      return this.view.build(actor.section, date);
    }
    const result = await this.gate.run(
      { userId: user.id, onBehalfOfStaffId: actor.onBehalfOfStaffId },
      {
        key: REGISTER_SUBMIT_ACTION,
        entityType: 'AttendanceRegister',
        entityId: registerId,
        schoolId: actor.section.schoolId,
        branchId: actor.section.branchId,
        title: `Attendance ${dto.date}`,
        payload,
      },
      () =>
        this.prisma.$transaction((tx) =>
          this.submitAction.apply(
            payload,
            {
              performedById: user.id,
              onBehalfOfStaffId: actor.onBehalfOfStaffId,
            },
            tx,
          ),
        ),
    );
    this.stage(actor.section, registerId, 'attendance.submit_request', {
      result: result.status,
      approvalId: result.approvalId,
    });
    return this.view.build(actor.section, date);
  }

  private async write(
    actor: {
      section: Section;
      onBehalfOfStaffId: string | null;
      helper: boolean;
    },
    date: Date,
    entries: EntryInputDto[],
    action: RegisterAction,
    ctx: { user: AuthUser; key: ReturnType<RegistersService['key']> },
  ) {
    const pastLock = await this.lock.isPastLock(actor.section.branchId, date);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const saved = await this.writer.save(tx, {
          section: actor.section,
          date,
          entries,
          userId: ctx.user.id,
          action,
          onBehalfOfStaffId: actor.onBehalfOfStaffId,
          helper: actor.helper,
          pastLock,
        });
        await this.requests.remember(tx, ctx.key, saved.registerId);
        return saved;
      });
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === ErrorCode.ALREADY_SUBMITTED
      ) {
        throw new AppError(
          ErrorCode.ALREADY_SUBMITTED,
          error.message,
          await this.view.build(actor.section, date),
        );
      }
      throw error;
    }
  }

  /** Late marks for students added to a submitted/locked register. */
  private async filled(
    section: Section,
    registerId: string,
    result: { filledStudentIds: string[] | null },
  ): Promise<void> {
    this.stage(section, registerId, 'attendance.fill_unmarked', {
      studentIds: result.filledStudentIds,
    });
    await this.absences.notify(registerId);
  }

  /** Holds a late register (PENDING_REVIEW) behind an approval; returns its id. */
  private async holdLate(
    user: AuthUser,
    section: Section,
    date: Date,
    payload: RegisterSubmitPayload,
  ): Promise<string> {
    const names = await this.prisma.section.findUniqueOrThrow({
      where: { id: section.id },
      select: { name: true, schoolClass: { select: { name: true } } },
    });
    const route = correctionApprover(user, section.branchId);
    return this.prisma.$transaction(async (tx) => {
      const roster = await this.repository.roster(section.id, date, tx);
      const ids = roster.map((s) => s.studentId);
      const leave = await this.repository.onLeave(ids, date, tx);
      await this.writer.assertComplete(tx, payload.registerId, ids, leave);
      const marks = await tx.attendanceEntry.groupBy({
        by: ['status'],
        where: { registerId: payload.registerId },
        _count: { _all: true },
      });
      const day = formatDate(date);
      const reason = `Submitted on ${formatDate(today())}, after attendance for ${day} closed`;
      const approval = await this.approvals.create(
        {
          type: 'ATTENDANCE_CORRECTION',
          entityType: LATE_REGISTER_ENTITY,
          entityId: payload.registerId,
          schoolId: section.schoolId,
          branchId: route.branchId,
          requestedById: user.id,
          title: `Late attendance: ${names.schoolClass.name} ${names.name} ${day}`,
          // Shown in the approval drawer; also replayed on approval.
          payload: {
            ...payload,
            className: names.schoolClass.name,
            sectionName: names.name,
            date: day,
            ...Object.fromEntries(
              marks.map((m) => [m.status.toLowerCase(), m._count._all]),
            ),
            reason,
          },
          reason,
          steps: [{ approverRole: route.approverRole }],
        },
        tx,
      );
      await this.submitAction.onHeld(payload, approval.id, tx);
      return approval.id;
    });
  }

  private async checkDate(section: Section, value: string): Promise<Date> {
    const date = parseDate(value);
    if (date > today()) throw invalid('Attendance cannot be marked ahead');
    const session = await this.prisma.academicSession.findUnique({
      where: { id: section.sessionId },
      select: { startDate: true, endDate: true },
    });
    if (session && (date < session.startDate || date > session.endDate)) {
      throw invalid(
        `${formatDate(date)} is outside the academic session of this section`,
      );
    }
    await this.workingDays.assertWorkingDay(section.branchId, date);
    return date;
  }

  private key(
    user: AuthUser,
    clientRequestId: string | undefined,
    action: string,
  ) {
    return { userId: user.id, clientRequestId, action };
  }

  private stage(section: Section, id: string, action: string, after: object) {
    this.audit.stage({
      action,
      entityType: 'AttendanceRegister',
      entityId: id,
      schoolId: section.schoolId,
      branchId: section.branchId,
      after,
    });
  }
}
