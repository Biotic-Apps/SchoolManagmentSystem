import type { ExpenseStatus } from '../../generated/prisma/client';
import { conflict } from '../../core/common/errors/errors';

/** Statuses that can still be edited (a rejected bill goes back to DRAFT). */
export const EDITABLE_STATUSES: ExpenseStatus[] = ['DRAFT', 'REJECTED'];

/** Statuses a payment can be recorded against. */
export const PAYABLE_STATUSES: ExpenseStatus[] = ['APPROVED', 'PARTIALLY_PAID'];

export interface PaymentOutcome {
  paidMinor: bigint;
  status: 'PARTIALLY_PAID' | 'PAID';
}

/** Adds a payment; never more than the remaining balance (409). */
export function applyExpensePayment(
  amountMinor: bigint,
  paidMinor: bigint,
  paymentMinor: bigint,
): PaymentOutcome {
  if (paymentMinor <= 0n) throw new Error('Payment must be positive');
  const remaining = amountMinor - paidMinor;
  if (paymentMinor > remaining) {
    throw conflict('Payment exceeds the remaining balance', {
      remainingMinor: Number(remaining),
    });
  }
  const paid = paidMinor + paymentMinor;
  return {
    paidMinor: paid,
    status: paid === amountMinor ? 'PAID' : 'PARTIALLY_PAID',
  };
}

/**
 * Takes a voided payment off a bill (audit F-04): the bill reopens as
 * PARTIALLY_PAID, or APPROVED when nothing is left paid.
 */
export function voidExpensePayment(
  expenseStatus: ExpenseStatus,
  paidMinor: bigint,
  paymentMinor: bigint,
): { paidMinor: bigint; status: 'APPROVED' | 'PARTIALLY_PAID' } {
  if (expenseStatus !== 'PAID' && expenseStatus !== 'PARTIALLY_PAID') {
    throw conflict(
      `Expense is ${expenseStatus}; its payments cannot be voided`,
    );
  }
  const paid = paidMinor - paymentMinor;
  if (paid < 0n) throw new Error('Voided more than was paid');
  return {
    paidMinor: paid,
    status: paid === 0n ? 'APPROVED' : 'PARTIALLY_PAID',
  };
}

export interface RemovableExpense {
  status: ExpenseStatus;
  paidMinor: bigint;
  approvalId: string | null;
  purchaseOrderId: string | null;
}

/**
 * How a DRAFT/REJECTED expense is removed: a draft that never went for
 * approval is deleted; one with approval history is CANCELLED so the trail
 * stays. Purchase-order bills and templates with recurring copies stay.
 */
export function removalOf(
  expense: RemovableExpense,
  recurringCopies: number,
): 'DELETE' | 'CANCEL' {
  if (!EDITABLE_STATUSES.includes(expense.status)) {
    throw conflict(
      `Expense is ${expense.status} and cannot be deleted` +
        (expense.status === 'APPROVED' ? '; cancel it instead' : ''),
    );
  }
  if (expense.purchaseOrderId) {
    throw conflict('A purchase-order bill cannot be deleted');
  }
  if (recurringCopies > 0) {
    throw conflict(
      'This recurring expense already has monthly copies and cannot be deleted',
    );
  }
  return expense.approvalId ? 'CANCEL' : 'DELETE';
}

/** Only an APPROVED bill with nothing paid yet can be cancelled. */
export function assertCancellable(expense: RemovableExpense): void {
  if (expense.status !== 'APPROVED') {
    throw conflict(
      `Expense is ${expense.status}; only an approved, unpaid bill can be cancelled`,
    );
  }
  if (expense.paidMinor > 0n) {
    throw conflict('Expense already has payments and cannot be cancelled');
  }
}
