import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service';
import { parseDate } from '../../core/common/dates';
import {
  conflict,
  forbidden,
  invalid,
  notFound,
} from '../../core/common/errors/errors';
import type { PageResult } from '../../core/common/pagination/page-result';
import { toPageResult } from '../../core/common/pagination/paginate';
import type { AuthUser } from '../../core/common/types/auth-user';
import { assertDateRange } from '../../core/common/validation/date-range';
import { isSuperAdmin } from '../../core/rbac/actor';
import type { Scope } from '../../core/rbac/scope/scope';
import type { AcademicSessionDto } from './dto/academic-session.dto';
import type { CreateSessionDto } from './dto/create-session.dto';
import type {
  CloseSessionDto,
  ReopenSessionDto,
} from './dto/reopen-session.dto';
import type { SessionQueryDto } from './dto/session-query.dto';
import type { UpdateSessionDto } from './dto/update-session.dto';
import { assertSessionOpen } from './session-lock';
import { toSessionDto } from './session.mapper';
import { SessionsRepository, type SessionRow } from './sessions.repository';

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string }).code === 'P2002';

/** "3 attendance registers, 2 terms" */
const describe = (counts: Record<string, number>): string =>
  Object.entries(counts)
    .map(([kind, n]) => `${n} ${kind}`)
    .join(', ');

/** Human-readable reasons a session is not ready to close (empty = ready). */
export function closeBlockerMessages(blockers: {
  exams: { name: string; status: string }[];
  pendingPromotions: number;
  activeEnrollments: number;
}): string[] {
  const reasons: string[] = [];
  if (blockers.exams.length > 0)
    reasons.push(
      `results not published for ${blockers.exams.map((e) => e.name).join(', ')}`,
    );
  if (blockers.pendingPromotions > 0)
    reasons.push(
      `${blockers.pendingPromotions} promotion decision(s) not applied`,
    );
  if (blockers.activeEnrollments > 0)
    reasons.push(
      `${blockers.activeEnrollments} student(s) still active without a promotion or leaving decision`,
    );
  return reasons;
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly repository: SessionsRepository,
    private readonly audit: AuditService,
  ) {}

  async list(
    scope: Scope,
    query: SessionQueryDto,
  ): Promise<PageResult<AcademicSessionDto>> {
    const { rows, total } = await this.repository.list(scope, query);
    return toPageResult(rows.map(toSessionDto), total, query);
  }

  /** Session readable in scope (shared with terms and sections). */
  async find(scope: Scope, id: string): Promise<SessionRow> {
    const row = await this.repository.findById(id);
    if (!row) throw notFound('Academic session');
    scope.assertReadBranch({ id: row.branchId, schoolId: row.schoolId });
    return row;
  }

  async create(
    user: AuthUser,
    scope: Scope,
    dto: CreateSessionDto,
  ): Promise<AcademicSessionDto> {
    const branch = await this.repository.findBranch(dto.branchId);
    if (!branch) throw invalid('Branch does not exist');
    scope.assertManageBranch(branch);
    const startDate = parseDate(dto.startDate);
    const endDate = parseDate(dto.endDate);
    assertDateRange(startDate, endDate);
    await this.assertNoOverlap(branch.id, startDate, endDate);
    const row = await this.repository
      .create({
        schoolId: branch.schoolId,
        branchId: branch.id,
        name: dto.name.trim(),
        startDate,
        endDate,
        createdById: user.id,
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error))
          throw conflict(`Session ${dto.name} already exists in this branch`);
        throw error;
      });
    return this.audited('session.create', undefined, row);
  }

  async update(
    user: AuthUser,
    scope: Scope,
    id: string,
    dto: UpdateSessionDto,
  ): Promise<AcademicSessionDto> {
    const before = await this.managed(scope, id);
    assertSessionOpen(before);
    const startDate = dto.startDate
      ? parseDate(dto.startDate)
      : before.startDate;
    const endDate = dto.endDate ? parseDate(dto.endDate) : before.endDate;
    assertDateRange(startDate, endDate);
    if (
      startDate.getTime() !== before.startDate.getTime() ||
      endDate.getTime() !== before.endDate.getTime()
    ) {
      await this.assertNoOverlap(before.branchId, startDate, endDate, id);
      const outside = await this.repository.recordsOutside(
        id,
        startDate,
        endDate,
      );
      if (Object.keys(outside).length > 0)
        throw conflict(
          `The new dates would leave ${describe(outside)} outside the session`,
          { reason: 'RECORDS_OUTSIDE_SESSION', outside },
        );
    }
    const row = await this.repository.update(id, {
      name: dto.name?.trim(),
      startDate,
      endDate,
      updatedById: user.id,
    });
    return this.audited('session.update', before, row);
  }

  async activate(
    user: AuthUser,
    scope: Scope,
    id: string,
  ): Promise<AcademicSessionDto> {
    const before = await this.managed(scope, id);
    assertSessionOpen(before);
    if (before.status === 'ACTIVE') return toSessionDto(before);
    const other = await this.repository.activeInBranch(before.branchId);
    if (other)
      throw conflict(`Session ${other.name} is already active in this branch`);
    const row = await this.repository
      .update(id, { status: 'ACTIVE', updatedById: user.id })
      .catch((error: unknown) => {
        if (isUniqueViolation(error))
          throw conflict('Another session is already active in this branch');
        throw error;
      });
    return this.audited('session.activate', before, row);
  }

  async close(
    user: AuthUser,
    scope: Scope,
    id: string,
    dto: CloseSessionDto = {},
  ): Promise<AcademicSessionDto> {
    const before = await this.managed(scope, id);
    assertSessionOpen(before);
    if (before.status !== 'ACTIVE')
      throw invalid('Only an ACTIVE session can be closed');
    const force = dto.force === true;
    if (force) {
      if (!isSuperAdmin(user))
        throw forbidden('Only a super admin can force-close a session');
      if ((dto.reason ?? '').trim().length < 3)
        throw invalid('Give a reason for force-closing');
    }
    // backendFlows §1.3 / audit #10: results published, promotions decided.
    // A super admin may override exams/promotions, never active students.
    const found = await this.repository.closeBlockers(id);
    const blockers = force
      ? { ...found, exams: [], pendingPromotions: 0 }
      : found;
    const reasons = closeBlockerMessages(blockers);
    if (reasons.length > 0)
      throw conflict(
        `The session cannot be closed yet: ${reasons.join('; ')}`,
        {
          reason: 'SESSION_NOT_READY',
          ...blockers,
        },
      );
    const row = await this.repository.update(id, {
      status: 'CLOSED',
      updatedById: user.id,
    });
    if (force)
      this.audit.stage({
        action: 'session.force-close',
        entityType: 'AcademicSession',
        entityId: id,
        schoolId: before.schoolId,
        branchId: before.branchId,
        before: {
          unpublishedExams: found.exams.map((e) => e.name),
          pendingPromotions: found.pendingPromotions,
        },
        after: { reason: dto.reason?.trim() },
      });
    return this.audited('session.close', before, row);
  }

  /**
   * Super admin only: undo a mistaken close (audit #10). The session becomes
   * ACTIVE again, so no other session of the branch may be active.
   */
  async reopen(
    user: AuthUser,
    scope: Scope,
    id: string,
    dto: ReopenSessionDto,
  ): Promise<AcademicSessionDto> {
    if (!isSuperAdmin(user))
      throw forbidden('Only a super admin can reopen a closed session');
    const reason = dto.reason.trim();
    if (reason.length < 3) throw invalid('Give a reason for reopening');
    const before = await this.managed(scope, id);
    if (before.status !== 'CLOSED')
      throw invalid('Only a CLOSED session can be reopened');
    const other = await this.repository.activeInBranch(before.branchId);
    if (other)
      throw conflict(
        `Session ${other.name} is active in this branch; only one session can be active`,
      );
    const row = await this.repository
      .update(id, { status: 'ACTIVE', updatedById: user.id })
      .catch((error: unknown) => {
        if (isUniqueViolation(error))
          throw conflict('Another session is already active in this branch');
        throw error;
      });
    const dtoAfter = toSessionDto(row);
    this.audit.stage({
      action: 'session.reopen',
      entityType: 'AcademicSession',
      entityId: row.id,
      schoolId: row.schoolId,
      branchId: row.branchId,
      before: toSessionDto(before),
      after: { ...dtoAfter, reason },
    });
    return dtoAfter;
  }

  private async assertNoOverlap(
    branchId: string,
    start: Date,
    end: Date,
    excludeId?: string,
  ) {
    const clash = await this.repository.overlapping(
      branchId,
      start,
      end,
      excludeId,
    );
    if (clash)
      throw conflict(`The dates overlap session ${clash.name} of this branch`, {
        reason: 'SESSION_OVERLAP',
      });
  }

  async managed(scope: Scope, id: string): Promise<SessionRow> {
    const row = await this.find(scope, id);
    scope.assertManageBranch({ id: row.branchId, schoolId: row.schoolId });
    return row;
  }

  private audited(
    action: string,
    before: SessionRow | undefined,
    after: SessionRow,
  ): AcademicSessionDto {
    const dto = toSessionDto(after);
    this.audit.stage({
      action,
      entityType: 'AcademicSession',
      entityId: after.id,
      schoolId: after.schoolId,
      branchId: after.branchId,
      before: before && toSessionDto(before),
      after: dto,
    });
    return dto;
  }
}
