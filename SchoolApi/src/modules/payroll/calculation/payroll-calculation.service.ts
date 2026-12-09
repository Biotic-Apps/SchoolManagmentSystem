import { Injectable } from '@nestjs/common';
import type { PayrollRun } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { conflict, notFound } from '../../../core/common/errors/errors';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { sumMinor } from '../../finance-core/money';
import { periodEnd, periodStart } from '../../finance-core/period';
import { OvertimeSyncService } from '../overtime/overtime-sync.service';
import {
  deductionsError,
  parseComponents,
  structureFor,
} from '../structures/current-structure';
import { CALCULABLE_STATUSES } from '../runs/run-status';
import { buildLine } from './line-builder';
import { PayrollInputsService } from './payroll-inputs.service';

export const assertCalculable = (run: PayrollRun): void => {
  if (!CALCULABLE_STATUSES.includes(run.status)) {
    throw conflict(`A ${run.status} payroll run cannot be recalculated`);
  }
  if (run.pendingApprovalIds.length > 0) {
    throw conflict('Payroll run has a pending approval');
  }
};

/**
 * Legacy structures saved before the PUT check may deduct more than the gross
 * pay; their line would silently clamp to zero (audit: legacy deductions > gross). Calculation
 * stops and names them so the structure is corrected first.
 */
export function assertStructuresPayable(
  rows: {
    staff: { name: string };
    structure: { basicMinor: bigint; allowances: unknown; deductions: unknown };
  }[],
): void {
  const bad = rows.filter(({ structure }) =>
    deductionsError({
      basicMinor: Number(structure.basicMinor),
      allowances: parseComponents(structure.allowances),
      deductions: parseComponents(structure.deductions),
    }),
  );
  if (bad.length === 0) return;
  const names = bad.map((r) => r.staff.name);
  throw conflict(
    `Salary deductions are more than the gross salary for ${names.join(', ')}. Correct their salary structure, then calculate again.`,
    { code: 'STRUCTURE_DEDUCTIONS_EXCEED_GROSS', staff: names },
  );
}

/** Builds the lines of a run; previous (unapproved) lines are replaced. */
@Injectable()
export class PayrollCalculationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inputs: PayrollInputsService,
    private readonly overtime: OvertimeSyncService,
    private readonly audit: AuditService,
  ) {}

  async calculate(runId: string, userId: string): Promise<number> {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
    });
    if (!run) throw notFound('Payroll run');
    assertCalculable(run);
    const monthStart = periodStart(run.month);
    const staff = await this.prisma.staff.findMany({
      // Every staff type with a salary structure; staff on leave are still paid.
      // Staff who joined by the month's end, plus those who left during the month
      // (paid for the days they worked, audit F-01).
      where: {
        branchId: run.branchId,
        joinDate: { lte: periodEnd(run.month) },
        OR: [
          { status: { in: ['ACTIVE', 'ON_LEAVE'] } },
          {
            status: { in: ['RESIGNED', 'TERMINATED'] },
            statusEffectiveDate: { gt: monthStart },
          },
        ],
      },
      include: { salaryStructures: true },
      orderBy: { name: 'asc' },
    });
    const paid = staff.flatMap((s) => {
      const structure = structureFor(s.salaryStructures, run.month);
      return structure ? [{ staff: s, structure }] : [];
    });
    assertStructuresPayable(paid);
    // Late check-outs become pending overtime first, so approvers see them.
    await this.overtime.sync(run.branchId, run.month);
    const inputs = await this.inputs.load(
      run.branchId,
      run.month,
      paid.map((p) => p.staff.id),
    );
    const lines = paid.map(({ staff: s, structure }) =>
      buildLine(run.id, s, structure, inputs),
    );

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payrollRun.updateMany({
        where: {
          id: run.id,
          version: run.version,
          status: { in: CALCULABLE_STATUSES },
          pendingApprovalIds: { isEmpty: true },
        },
        data: {
          status: 'CALCULATED',
          calculatedAt: new Date(),
          calculatedById: userId,
          reviewedById: null,
          reviewedAt: null,
          approvalId: null,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) throw conflict('Payroll run changed, reload');
      await tx.payrollLine.deleteMany({ where: { runId: run.id } });
      await tx.payrollLine.createMany({ data: lines });
    });
    this.audit.stage({
      action: 'payroll.run_calculate',
      entityType: 'PayrollRun',
      entityId: run.id,
      schoolId: run.schoolId,
      branchId: run.branchId,
      actorId: userId,
      before: { status: run.status },
      after: {
        status: 'CALCULATED',
        lines: lines.length,
        netMinor: Number(sumMinor(lines.map((l) => BigInt(l.netMinor)))),
      },
    });
    return lines.length;
  }
}
