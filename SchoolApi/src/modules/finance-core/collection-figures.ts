import type { Prisma } from '../../generated/prisma/client';
import { periodEnd, periodStart } from './period';

/**
 * One definition of "billed" and "collected" for every finance screen
 * (fee collection report, branch comparison, finance dashboard, P&L), so the
 * same month shows the same figures everywhere (audit F-14).
 *
 * - Billed (accrual): invoices that were issued and not cancelled, of every
 *   source (generated, ad-hoc, store sale, opening). A monthly invoice counts
 *   in its billing period; an invoice without a period (ad-hoc, sale) counts
 *   in the month of its issue date.
 * - Collected (cash basis): payments received in the range that are not
 *   reversed (gross), minus refunds paid back in the range (approved refunds,
 *   dated by approval day). Net = gross − refunds.
 */

/** Invoice statuses that are not billed: never issued, or cancelled. */
export const NOT_BILLED_STATUSES = ['DRAFT', 'CANCELLED'] as const;

/** Where clause for invoices billed in `month` (`YYYY-MM`). */
export function billedInvoicesWhere(month: string): Prisma.InvoiceWhereInput {
  return {
    status: { notIn: [...NOT_BILLED_STATUSES] },
    OR: [
      { period: month },
      {
        period: null,
        issueDate: { gte: periodStart(month), lte: periodEnd(month) },
      },
    ],
  };
}

/** Where clause for payments collected on `receivedOn` (a day or a range). */
export function collectedPaymentsWhere(
  receivedOn: Date | { gte: Date; lte: Date },
): Prisma.PaymentWhereInput {
  return { status: { not: 'REVERSED' }, receivedOn };
}

export interface CollectionFigures {
  /** Payments received (not reversed). */
  grossMinor: bigint;
  /** Refunds paid back. */
  refundedMinor: bigint;
  /** What the school kept: gross − refunds. */
  netMinor: bigint;
}

export const collectionFigures = (
  grossMinor: bigint,
  refundedMinor: bigint,
): CollectionFigures => ({
  grossMinor,
  refundedMinor,
  netMinor: grossMinor - refundedMinor,
});
