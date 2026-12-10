import { Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service';
import {
  conflict,
  forbidden,
  invalid,
} from '../../../core/common/errors/errors';
import { toJson } from '../../../core/common/prisma-json';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { SchoolPeopleService } from '../../school-day/school-people.service';
import { currentMonth, PayrollAccess } from '../payroll-access.service';
import { assertMonthOpen, markRunsStale } from '../runs/run-staleness';
import { APPROVED_STATUSES } from '../runs/run-status';
import {
  deductionsError,
  sortStructures,
  structureFor,
} from './current-structure';
import type {
  PutSalaryStructureDto,
  SalaryStructuresDto,
} from './dto/salary-structure.dto';
import { toSalaryStructureDto } from './salary-structure.mapper';
import {
  assertMayChangeStructure,
  type StructureTarget,
} from './structure-guard';

/** Append-only salary structure history per staff member. */
@Injectable()
export class SalaryStructureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PayrollAccess,
    private readonly people: SchoolPeopleService,
    private readonly audit: AuditService,
  ) {}

  async get(
    user: AuthUser,
    scope: Scope,
    staffId: string,
  ): Promise<SalaryStructuresDto> {
    const staff = await this.access.staff(scope, staffId);
    if (staff.userId !== user.id) {
      // security.md §5: reads of another person's pay are logged.
      await this.audit.recordNow({
        action: 'payroll.salary_structure_read',
        entityType: 'Staff',
        entityId: staff.id,
        schoolId: staff.schoolId,
        branchId: staff.branchId,
      });
    }
    return this.history(staffId);
  }

  private async history(staffId: string): Promise<SalaryStructuresDto> {
    const rows = sortStructures(
      await this.prisma.salaryStructure.findMany({ where: { staffId } }),
    );
    const names = await this.people.names(rows.map((r) => r.createdById));
    const current = structureFor(rows, currentMonth());
    return {
      current: current ? toSalaryStructureDto(current, names) : null,
      history: rows.map((row) => toSalaryStructureDto(row, names)),
    };
  }

  /** Roles of the staff member now, and whether they are the branch principal. */
  private async targetOf(staff: {
    userId: string | null;
    branchId: string;
  }): Promise<StructureTarget> {
    if (!staff.userId) return { roles: [], isBranchPrincipal: false };
    const now = new Date();
    const [assignments, principalUserId] = await Promise.all([
      this.prisma.roleAssignment.findMany({
        where: {
          userId: staff.userId,
          revokedAt: null,
          validFrom: { lte: now },
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        select: { role: { select: { key: true } } },
      }),
      this.people.principalOf(staff.branchId),
    ]);
    return {
      roles: assignments.map((a) => a.role.key),
      isBranchPrincipal: principalUserId === staff.userId,
    };
  }

  async put(
    user: AuthUser,
    scope: Scope,
    staffId: string,
    dto: PutSalaryStructureDto,
  ): Promise<SalaryStructuresDto> {
    const staff = await this.access.staff(scope, staffId);
    if (staff.userId === user.id) {
      throw forbidden('You cannot change your own salary structure');
    }
    assertMayChangeStructure(user.activeRole, await this.targetOf(staff));
    const tooMuch = deductionsError(dto);
    if (tooMuch) throw invalid(tooMuch);
    // audit F-03: a structure change reaches every unapproved run from its
    // effective month; refused while one is in approval, and calculated or
    // reviewed runs go back to DRAFT so the old pay cannot be approved.
    const months = { gte: dto.effectiveFrom };
    await assertMonthOpen(this.prisma, staff.branchId, months);
    // Live QA: a change dated into an approved/paid/closed month rewrote
    // history (that month was already paid at the old rate).
    const frozen = await this.prisma.payrollRun.findFirst({
      where: {
        branchId: staff.branchId,
        month: months,
        status: { in: APPROVED_STATUSES },
      },
      orderBy: { month: 'desc' },
      select: { month: true },
    });
    if (frozen) {
      throw conflict(
        `Payroll for ${frozen.month} is already approved. Choose a month after ${frozen.month}.`,
        { reason: 'RUN_APPROVED' },
      );
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.salaryStructure.create({
        data: {
          schoolId: staff.schoolId,
          branchId: staff.branchId,
          staffId,
          effectiveFrom: dto.effectiveFrom,
          basicMinor: BigInt(dto.basicMinor),
          allowances: toJson(dto.allowances),
          deductions: toJson(dto.deductions),
          reason: dto.reason?.trim() || null,
          overtimeRateMinor: dto.overtimeRateMinor
            ? BigInt(dto.overtimeRateMinor)
            : null,
          createdById: user.id,
        },
      });
      await markRunsStale(
        tx,
        this.audit,
        staff.branchId,
        months,
        `Salary structure changed for ${staff.name}`,
      );
      return created;
    });
    this.audit.stage({
      action: 'payroll.structure_set',
      entityType: 'SalaryStructure',
      entityId: row.id,
      schoolId: staff.schoolId,
      branchId: staff.branchId,
      after: {
        staffId,
        effectiveFrom: dto.effectiveFrom,
        basicMinor: dto.basicMinor,
        allowances: dto.allowances,
        deductions: dto.deductions,
        overtimeRateMinor: dto.overtimeRateMinor ?? null,
        reason: row.reason,
      },
    });
    return this.history(staffId);
  }
}
