import { Injectable } from '@nestjs/common';
import type { FeeHead } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import {
  conflict,
  forbidden,
  forbiddenScope,
  invalid,
  notFound,
} from '../../../core/common/errors/errors';
import { isPrismaKnownError } from '../../../core/common/errors/prisma-error.mapper';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { SYSTEM_FEE_HEADS } from '../../finance-core/system-fee-heads';
import type {
  CreateFeeHeadDto,
  FeeHeadDto,
  FeeHeadQueryDto,
  UpdateFeeHeadDto,
} from './dto/fee-head.dto';

export const toFeeHeadDto = (row: FeeHead): FeeHeadDto => ({
  id: row.id,
  schoolId: row.schoolId,
  code: row.code,
  name: row.name,
  kind: row.kind,
  refundable: row.refundable,
  system: row.system,
  status: row.status,
});

const RESERVED = new Set<string>(
  Object.values(SYSTEM_FEE_HEADS).map((h) => h.code),
);

/** School-wide fee heads (Tuition, Transport, …). */
@Injectable()
export class FeeHeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(scope: Scope, query: FeeHeadQueryDto): Promise<FeeHeadDto[]> {
    const schoolId = this.resolveSchool(scope, query.schoolId);
    scope.assertReadSchool(schoolId);
    const rows = await this.prisma.feeHead.findMany({
      where: { schoolId },
      orderBy: [{ system: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toFeeHeadDto);
  }

  /**
   * Staff with `fees.add` who manage the school or one of its branches
   * (accountants are branch-scoped); plain members with read scope cannot
   * change the school-wide catalogue (audit S17).
   */
  async create(scope: Scope, dto: CreateFeeHeadDto): Promise<FeeHeadDto> {
    await this.assertCanChange(scope, dto.schoolId);
    const code = dto.code.trim().toUpperCase();
    if (RESERVED.has(code)) throw conflict(`Fee head code ${code} is reserved`);
    try {
      const row = await this.prisma.feeHead.create({
        data: {
          schoolId: dto.schoolId,
          code,
          name: dto.name.trim(),
          kind: dto.kind,
          refundable: dto.refundable,
        },
      });
      this.audit.stage({
        action: 'fee_head.create',
        entityType: 'FeeHead',
        entityId: row.id,
        schoolId: row.schoolId,
        after: toFeeHeadDto(row),
      });
      return toFeeHeadDto(row);
    } catch (error) {
      if (isPrismaKnownError(error) && error.code === 'P2002')
        throw conflict(`Fee head code ${code} already exists`);
      throw error;
    }
  }

  /**
   * Fixes a typo in a head (audit L8). Invoices keep the line text they were
   * made with; plans and new invoices show the new name.
   */
  async update(
    scope: Scope,
    id: string,
    dto: UpdateFeeHeadDto,
  ): Promise<FeeHeadDto> {
    const before = await this.findChangeable(scope, id);
    const code = dto.code?.trim().toUpperCase();
    if (code && code !== before.code && RESERVED.has(code))
      throw conflict(`Fee head code ${code} is reserved`);
    try {
      const row = await this.prisma.feeHead.update({
        where: { id },
        data: {
          code,
          name: dto.name?.trim(),
          kind: dto.kind,
          refundable: dto.refundable,
        },
      });
      this.audit.stage({
        action: 'fee_head.update',
        entityType: 'FeeHead',
        entityId: id,
        schoolId: row.schoolId,
        before: toFeeHeadDto(before),
        after: toFeeHeadDto(row),
      });
      return toFeeHeadDto(row);
    } catch (error) {
      if (isPrismaKnownError(error) && error.code === 'P2002')
        throw conflict(`Fee head code ${code} already exists`);
      throw error;
    }
  }

  /**
   * ACTIVE → ARCHIVED: the head can no longer be put in a plan, a one-off
   * invoice or a concession. Refused while a live (draft or approved) plan
   * still bills it, so archiving never changes what is billed.
   */
  async archive(scope: Scope, id: string): Promise<FeeHeadDto> {
    const head = await this.findChangeable(scope, id);
    if (head.status === 'ARCHIVED')
      throw conflict('The fee head is already archived');
    const plans = await this.prisma.feePlan.findMany({
      where: {
        status: { not: 'ARCHIVED' },
        items: { some: { feeHeadId: id } },
      },
      select: { name: true },
      orderBy: { name: 'asc' },
      take: 3,
    });
    if (plans.length > 0) {
      const names = plans.map((p) => `"${p.name}"`).join(', ');
      throw conflict(
        `${head.name} is still used by the fee plan ${names}; remove it from the plan or archive the plan first`,
      );
    }
    return this.setStatus(head, 'ARCHIVED');
  }

  /** ARCHIVED → ACTIVE (an archive made by mistake). */
  async restore(scope: Scope, id: string): Promise<FeeHeadDto> {
    const head = await this.findChangeable(scope, id);
    if (head.status === 'ACTIVE') throw conflict('The fee head is active');
    return this.setStatus(head, 'ACTIVE');
  }

  private async setStatus(
    head: FeeHead,
    status: 'ACTIVE' | 'ARCHIVED',
  ): Promise<FeeHeadDto> {
    const moved = await this.prisma.feeHead.updateMany({
      where: { id: head.id, status: head.status },
      data: { status },
    });
    if (moved.count === 0) throw conflict('The fee head changed; reload it');
    this.audit.stage({
      action: status === 'ARCHIVED' ? 'fee_head.archive' : 'fee_head.restore',
      entityType: 'FeeHead',
      entityId: head.id,
      schoolId: head.schoolId,
      before: { status: head.status },
      after: { status },
    });
    return toFeeHeadDto({ ...head, status });
  }

  /** A school head the caller may change; system heads are fixed. */
  private async findChangeable(scope: Scope, id: string): Promise<FeeHead> {
    const head = await this.prisma.feeHead.findUnique({ where: { id } });
    if (!head || !scope.canReadSchool(head.schoolId))
      throw notFound('Fee head');
    if (head.system)
      throw conflict(
        'System fee heads are billed automatically and cannot be changed',
      );
    await this.assertCanChange(scope, head.schoolId);
    return head;
  }

  /**
   * Staff who manage the school or one of its branches (accountants are
   * branch-scoped); plain members with read scope cannot change the
   * school-wide catalogue (audit S17).
   */
  private async assertCanChange(scope: Scope, schoolId: string): Promise<void> {
    scope.assertReadSchool(schoolId);
    if (scope.guardian) throw forbidden('Parents cannot change fee heads');
    if (scope.canManageSchool(schoolId)) return;
    const managed = await this.prisma.branch.count({
      where: { schoolId, id: { in: [...scope.branchIds] } },
    });
    if (managed === 0) throw forbiddenScope();
  }

  private resolveSchool(scope: Scope, schoolId?: string): string {
    if (schoolId) return schoolId;
    const schools = [...scope.memberSchoolIds];
    if (schools.length === 1) return schools[0];
    throw invalid('schoolId is required');
  }
}
