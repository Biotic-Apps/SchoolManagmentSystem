import { Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service';
import { parseDate } from '../../../core/common/dates';
import { conflict, invalid } from '../../../core/common/errors/errors';
import { schoolDate } from '../../../core/common/school-time';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { LeaverInvoicesService } from '../../finance-core/leaver-invoices.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type {
  ChangeSectionDto,
  WithdrawStudentDto,
} from '../dto/enrollment-actions.dto';
import type { EnrollmentDto } from '../dto/student.dto';
import { IdCardService } from '../id-card/id-card.service';
import { StudentAccessService } from '../student-access.service';
import { toEnrollmentDto } from '../student.mapper';
import type { StudentRow } from '../students.repository';
import { ENROLLMENT_INCLUDE } from '../students.repository';
import { EnrollmentWriter } from './enrollment-writer';
import { sectionChangeMode } from './section-change';

@Injectable()
export class EnrollmentActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: StudentAccessService,
    private readonly writer: EnrollmentWriter,
    private readonly audit: AuditService,
    private readonly leavers: LeaverInvoicesService,
    private readonly idCards: IdCardService,
  ) {}

  async withdraw(
    user: AuthUser,
    scope: Scope,
    studentId: string,
    dto: WithdrawStudentDto,
  ): Promise<EnrollmentDto> {
    const student = await this.access.manage(scope, studentId);
    const current = this.active(student);
    const effective = parseDate(dto.effectiveDate);
    if (effective < current.startDate)
      throw invalid('effectiveDate is before the enrollment start');
    const open = await this.prisma.transfer.count({
      where: { studentId, status: 'REQUESTED' },
    });
    if (open > 0) throw conflict('Cancel the open transfer first');

    const { row, invoices } = await this.prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: studentId },
        data: { status: 'WITHDRAWN', updatedById: user.id },
      });
      const ended = await tx.enrollment.update({
        where: { id: current.id },
        data: {
          status: 'WITHDRAWN',
          endDate: effective,
          reason: dto.reason,
          updatedById: user.id,
        },
        include: ENROLLMENT_INCLUDE,
      });
      // Months after leaving are not owed: drafts cancelled, issued ones listed.
      const leaver = await this.leavers.afterLeaving(
        tx,
        studentId,
        effective,
        user.id,
      );
      return { row: ended, invoices: leaver };
    });
    this.audit.stage({
      action: 'student.withdraw',
      entityType: 'Student',
      entityId: studentId,
      schoolId: student.schoolId,
      branchId: current.branchId,
      before: { enrollmentStatus: 'ACTIVE' },
      after: {
        enrollmentStatus: 'WITHDRAWN',
        ...dto,
        cancelledInvoiceIds: invoices.cancelledIds,
        openInvoiceIds: invoices.openIds,
      },
    });
    return toEnrollmentDto(row);
  }

  /**
   * Same session and branch. A move closes the current enrollment on the
   * effective date and opens one in the new section, so the history keeps
   * both; a roll-number fix or a same-day correction edits the row.
   */
  async changeSection(
    user: AuthUser,
    scope: Scope,
    studentId: string,
    dto: ChangeSectionDto,
  ): Promise<EnrollmentDto> {
    const student = await this.access.manage(scope, studentId);
    const current = this.active(student);
    const target = await this.prisma.section.findUnique({
      where: { id: dto.sectionId },
    });
    if (
      !target ||
      target.sessionId !== current.sessionId ||
      target.branchId !== current.branchId
    ) {
      throw invalid('Target section must be in the same session and branch');
    }
    const effective = parseDate(dto.effectiveDate);
    const mode = sectionChangeMode({
      current,
      targetSectionId: target.id,
      effective,
      today: parseDate(schoolDate()),
      rollNo: dto.rollNo,
    });

    const row = await this.prisma.$transaction(async (tx) => {
      if (mode === 'CORRECT') {
        const seat = await this.writer.reserveSeat(tx, target.id, {
          rollNo: dto.rollNo,
          excludeEnrollmentId: current.id,
        });
        return tx.enrollment.update({
          where: { id: current.id },
          data: {
            sectionId: target.id,
            rollNo: seat.rollNo,
            // A correction keeps the row's own reason (e.g. "Admission"); the
            // correction itself is in the audit log (live QA).
            updatedById: user.id,
          },
          include: ENROLLMENT_INCLUDE,
        });
      }
      const ended = await tx.enrollment.updateMany({
        where: { id: current.id, status: 'ACTIVE' },
        data: {
          status: 'SECTION_CHANGED',
          endDate: effective,
          // The old row keeps why it began; the new row carries the move's reason.
          updatedById: user.id,
        },
      });
      if (ended.count === 0) throw conflict('Student has no active enrollment');
      const created = await this.writer.enroll(tx, {
        studentId,
        sectionId: target.id,
        startDate: effective,
        actorId: user.id,
        rollNo: dto.rollNo,
        reason: dto.reason,
      });
      return tx.enrollment.findUniqueOrThrow({
        where: { id: created.id },
        include: ENROLLMENT_INCLUDE,
      });
    });
    // The card prints the class: the newest one must not show the old section.
    if (row.sectionId !== current.sectionId)
      await this.idCards.refresh(student.schoolId, studentId, user.id);
    this.audit.stage({
      action: 'student.change_section',
      entityType: 'Student',
      entityId: studentId,
      schoolId: student.schoolId,
      branchId: current.branchId,
      before: {
        enrollmentId: current.id,
        sectionId: current.sectionId,
        rollNo: current.rollNo,
      },
      after: {
        enrollmentId: row.id,
        sectionId: row.sectionId,
        rollNo: row.rollNo,
        effectiveDate: dto.effectiveDate,
        reason: dto.reason,
      },
    });
    return toEnrollmentDto(row);
  }

  private active(student: StudentRow) {
    const current = student.enrollments.find((e) => e.status === 'ACTIVE');
    if (!current) throw conflict('Student has no active enrollment');
    return current;
  }
}
