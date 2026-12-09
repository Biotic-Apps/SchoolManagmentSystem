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
  netMinor: bigint;
  /** Every payment of the line, voided ones included. */
  payments: { amountMinor: bigint; paidOn: Date; voidedAt: Date | null }[];
  run: { approvedAt: Date | null };
}

/** A withheld-deduction booking: + when settled, − when a void unsettles. */
export interface WithheldMovement {
  day: string;
  amountMinor: bigint;
}

/**
 * Withheld deductions of one line as P&L movements, void-aware like
 * "Salaries paid": the deductions are booked on the school day the salary was
 * settled (the payment that made it fully paid; the run's approval day for a
 * zero-net line). A void that leaves the line owing again books the reversal
 * on the void day (school time), and paying it again books it once more, so a
 * past or closed month is never rewritten.
 */
export function withheldMovements(line: SettledLine): WithheldMovement[] {
  const amount = withheldOfLine(line);
  if (amount === 0n) return [];
  if (line.netMinor <= 0n) {
    return line.run.approvedAt
      ? [{ day: schoolDate(line.run.approvedAt), amountMinor: amount }]
      : [];
  }
  // Payments before voids on the same day (a void never precedes its payment).
  const events: { day: string; order: number; deltaMinor: bigint }[] = [];
  for (const p of line.payments) {
    const paidDay = formatDate(p.paidOn);
    events.push({ day: paidDay, order: 0, deltaMinor: p.amountMinor });
    if (p.voidedAt) {
      const voidDay = schoolDate(p.voidedAt);
      events.push({
        day: voidDay > paidDay ? voidDay : paidDay,
        order: 1,
        deltaMinor: -p.amountMinor,
      });
    }
  }
  events.sort((a, b) =>
    a.day === b.day ? a.order - b.order : a.day < b.day ? -1 : 1,
  );
  const moves: WithheldMovement[] = [];
  let paid = 0n;
  for (const event of events) {
    const wasSettled = paid >= line.netMinor;
    paid += event.deltaMinor;
    const settled = paid >= line.netMinor;
    if (settled && !wasSettled) {
      moves.push({ day: event.day, amountMinor: amount });
    } else if (wasSettled && !settled) {
      moves.push({ day: event.day, amountMinor: -amount });
    }
  }
  return moves;
}

/** Withheld deductions booked between `from` and `to` (inclusive). */
export function withheldBetween(
  lines: readonly SettledLine[],
  from: string,
  to: string,
): bigint {
  let total = 0n;
  for (const line of lines) {
    for (const move of withheldMovements(line)) {
      if (move.day >= from && move.day <= to) total += move.amountMinor;
    }
  }
  return total;
}
