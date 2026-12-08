import { formatDate } from '../../core/common/dates';
import { schoolDate } from '../../core/common/school-time';
import { CARRY_REASON_PREFIX } from '../payroll/calculation/carry-forward';
import { parseLineDetail } from '../payroll/calculation/line-detail';
import { adjustmentSign } from '../payroll/calculation/payroll-calc';

/** Stored payroll line columns the withheld amount needs. */
export interface WithheldLine {
  basicMinor: bigint;
  allowancesMinor: bigint;
  overtimeMinor: bigint;
  leaveDeductionMinor: bigint;
  deductionsMinor: bigint;
  detail: unknown;
}

/**
 * Deductions actually withheld from one line: the structure deductions (tax,
 * EOBI, other) plus deductions carried in from last month, but never more than
 * the pay could cover. What did not fit is carried to next month and counted
 * there when it is recovered, so nothing is counted twice.
 */
export function withheldOfLine(line: WithheldLine): bigint {
  const detail = parseLineDetail(line.detail);
  let additions = 0n;
  let carriedIn = 0n;
  for (const adj of detail.adjustments) {
    const amount = BigInt(adj.amountMinor);
    if (adjustmentSign(adj.kind) > 0n) additions += amount;
    else if (adj.reason.startsWith(CARRY_REASON_PREFIX)) carriedIn += amount;
  }
  const pay =
    line.basicMinor +
    line.allowancesMinor +
    line.overtimeMinor -
    line.leaveDeductionMinor +
    additions;
  const owed = line.deductionsMinor + carriedIn;
  if (pay <= 0n) return 0n;
  return owed < pay ? owed : pay;
}

export interface SettledLine extends WithheldLine {
  status: string;
  netMinor: bigint;
  payments: { paidOn: Date }[];
  run: { approvedAt: Date | null };
}

/**
 * School date (`YYYY-MM-DD`) the line's salary was settled: the last payment
 * once fully paid, or the run's approval day for a zero-net line (nothing to
 * pay). Null while salary is still owed — deductions are withheld when the
 * salary is paid, matching "Salaries paid" (cash basis).
 */
export function settledOn(line: SettledLine): string | null {
  if (line.status !== 'PAID') return null;
  if (line.payments.length > 0) {
    return line.payments
      .map((p) => formatDate(p.paidOn))
      .reduce((a, b) => (a > b ? a : b));
  }
  if (line.netMinor === 0n && line.run.approvedAt) {
    return schoolDate(line.run.approvedAt);
  }
  return null;
}

/** Withheld deductions of lines settled between `from` and `to` (inclusive). */
export function withheldBetween(
  lines: readonly SettledLine[],
  from: string,
  to: string,
): bigint {
  let total = 0n;
  for (const line of lines) {
    const day = settledOn(line);
    if (day !== null && day >= from && day <= to) total += withheldOfLine(line);
  }
  return total;
}
