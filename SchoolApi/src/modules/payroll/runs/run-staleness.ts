import type { PayrollRun, Prisma } from '../../../generated/prisma/client';
import type { AuditService } from '../../../core/audit/audit.service';
import { conflict } from '../../../core/common/errors/errors';
import { schoolDate } from '../../../core/common/school-time';
import { parseLineDetail } from '../calculation/line-detail';
import { payslipMonth } from '../payslips/payslip-pdf';
import { APPROVED_STATUSES } from './run-status';
import { runFinalFrom } from './run-month';

type Db = Prisma.TransactionClient;

type RunRef = Pick<
  PayrollRun,
  'id' | 'branchId' | 'month' | 'calculatedAt' | 'pendingApprovalIds'
>;

const STALE_STATUSES = ['CALCULATED', 'REVIEWED'] as const;

/**
 * audit F-02: lines calculated before the month's last day miss the rest of
 * the month's attendance, leave and adjustments, so they cannot be reviewed
 * or approved; the run must be recalculated first.
 */
export function assertCalculatedAfterMonthEnd(
  run: Pick<PayrollRun, 'month' | 'calculatedAt'>,
): void {
  const from = runFinalFrom(run.month);
  const on = run.calculatedAt ? schoolDate(run.calculatedAt) : null;
  if (on && on >= from) return;
  throw conflict(
    `Recalculate first: payroll for ${payslipMonth(run.month)} was ${on ? `calculated on ${on}` : 'not calculated'}, before the month's last day (${from}), so later attendance, leave and adjustments are missing`,
    {
      code: 'RECALCULATE_FIRST',
      reason: 'CALCULATED_EARLY',
      calculatedOn: on,
      allowedFrom: from,
    },
  );
}

/**
 * audit F-03: inputs of the run's month that changed after its lines were
 * calculated (and so are not in them). Empty when the lines are current.
 */
export async function staleInputs(db: Db, run: RunRef): Promise<string[]> {
  const calculatedAt = run.calculatedAt;
  if (!calculatedAt) return ['the run has not been calculated'];
  const lines = await db.payrollLine.findMany({
    where: { runId: run.id },
    select: { staffId: true, detail: true },
  });
  const included = new Set(
    lines.flatMap((l) =>
      parseLineDetail(l.detail).adjustments.map((a) => a.id),
    ),
  );
  const pending = await db.payrollAdjustment.findMany({
    where: {
      branchId: run.branchId,
      month: run.month,
      status: 'PENDING',
      staffId: { in: lines.map((l) => l.staffId) },
    },
    select: { id: true },
  });
  const structures = await db.salaryStructure.count({
    where: {
      branchId: run.branchId,
      effectiveFrom: { lte: run.month },
      createdAt: { gt: calculatedAt },
    },
  });
  const overtime = await db.payrollOvertime.count({
    where: {
      branchId: run.branchId,
      month: run.month,
      decidedAt: { gt: calculatedAt },
    },
  });
  const missing = pending.filter((a) => !included.has(a.id)).length;
  return [
    ...(missing ? [`${missing} adjustment(s) are not in the lines`] : []),
    ...(structures ? ['a salary structure changed after calculation'] : []),
    ...(overtime
      ? ['overtime was approved or rejected after calculation']
      : []),
  ];
}

/** Review/approve guard: F-02 timing plus F-03 inputs changed since calculation. */
export async function assertRunFresh(db: Db, run: RunRef): Promise<void> {
  assertCalculatedAfterMonthEnd(run);
  const reasons = await staleInputs(db, run);
  if (reasons.length === 0) return;
  throw conflict(`Recalculate first: ${reasons.join('; ')}`, {
    code: 'RECALCULATE_FIRST',
    reason: 'INPUTS_CHANGED',
    reasons,
  });
}

/**
 * A payroll input of `month` (adjustment, structure, overtime decision) may
 * change only while the run is not approved or in approval (audit F-03).
 */
export async function assertMonthOpen(
  db: Db,
  branchId: string,
  months: { gte: string } | string,
): Promise<void> {
  const runs = await db.payrollRun.findMany({
    where: {
      branchId,
      month: months,
      status: { in: [...APPROVED_STATUSES, ...STALE_STATUSES] },
    },
  });
  for (const run of runs) {
    if (typeof months === 'string' && APPROVED_STATUSES.includes(run.status)) {
      throw conflict(`Payroll for ${run.month} is already approved`, {
        reason: 'RUN_APPROVED',
      });
    }
    const inApproval =
      run.status === 'REVIEWED' &&
      (run.pendingApprovalIds.length > 0 ||
        (run.approvalId !== null &&
          (await db.approvalRequest.count({
            where: { id: run.approvalId, status: 'PENDING' },
          })) > 0));
    if (inApproval) {
      throw conflict(`Payroll for ${run.month} is awaiting approval`, {
        reason: 'RUN_IN_APPROVAL',
      });
    }
  }
}

/**
 * Sends CALCULATED/REVIEWED runs of the branch back to DRAFT after one of
 * their inputs changed (audit F-03), so they must be recalculated before
 * review/approval and nothing is silently dropped. Returns the reset months.
 */
export async function markRunsStale(
  db: Db,
  audit: AuditService,
  branchId: string,
  months: { gte: string } | string,
  reason: string,
): Promise<string[]> {
  const runs = await db.payrollRun.findMany({
    where: {
      branchId,
      month: months,
      status: { in: [...STALE_STATUSES] },
      pendingApprovalIds: { isEmpty: true },
    },
  });
  const reset: string[] = [];
  for (const run of runs) {
    const updated = await db.payrollRun.updateMany({
      where: {
        id: run.id,
        status: { in: [...STALE_STATUSES] },
        pendingApprovalIds: { isEmpty: true },
      },
      data: {
        status: 'DRAFT',
        reviewedById: null,
        reviewedAt: null,
        approvalId: null,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) continue;
    reset.push(run.month);
    audit.stage({
      action: 'payroll.run_invalidated',
      entityType: 'PayrollRun',
      entityId: run.id,
      schoolId: run.schoolId,
      branchId: run.branchId,
      before: { status: run.status },
      after: { status: 'DRAFT', reason },
    });
  }
  return reset;
}
