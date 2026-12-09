import { periodOf } from '../../finance-core/period';

export interface BillingEnrollment {
  status: string;
  startDate: Date;
  endDate: Date | null;
}

/**
 * Audit F-07: a generated (monthly) invoice may only be issued while the
 * student is still enrolled for that month: an ACTIVE enrollment in the
 * invoice's branch, or one that ended (withdrawn, transferred, graduated) in
 * or after the billed month. A student who left before the month owes
 * nothing for it.
 */
export function billableForPeriod(
  enrollments: readonly BillingEnrollment[],
  period: string,
): boolean {
  return enrollments.some((e) => {
    if (periodOf(e.startDate) > period) return false;
    if (e.status === 'ACTIVE') return true;
    return e.endDate !== null && periodOf(e.endDate) >= period;
  });
}
