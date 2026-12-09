import type {
  PayrollLineStatus,
  PayrollRunStatus,
} from '../../../generated/prisma/client';
import { forbidden } from '../../../core/common/errors/errors';

/** Four-eyes: whoever disburses salaries never pays their own (403). */
export function assertNotOwnSalary(
  staffUserId: string | null | undefined,
  actorId: string,
): void {
  if (staffUserId && staffUserId === actorId) {
    throw forbidden(
      'You cannot record a payment of your own salary; another finance user must record it',
    );
  }
}

/** Line status from what was paid against its net. */
export function lineStatusOf(
  netMinor: bigint,
  paidMinor: bigint,
): PayrollLineStatus {
  if (paidMinor >= netMinor) return 'PAID';
  return paidMinor > 0n ? 'PARTIALLY_PAID' : 'UNPAID';
}

/** Run status after a payment: PAID once every line is paid. */
export const runStatusAfterPayment = (
  lineStatuses: PayrollLineStatus[],
): PayrollRunStatus =>
  lineStatuses.every((s) => s === 'PAID') ? 'PAID' : 'PARTIALLY_PAID';

/**
 * Run status after a payment is voided (audit F-04): PAID only if every line
 * is still paid, PARTIALLY_PAID while any money stays paid, else APPROVED.
 */
export const runStatusAfterVoid = (
  lines: { status: PayrollLineStatus; paidMinor: bigint }[],
): PayrollRunStatus => {
  if (lines.every((l) => l.status === 'PAID')) return 'PAID';
  return lines.some((l) => l.paidMinor > 0n) ? 'PARTIALLY_PAID' : 'APPROVED';
};
