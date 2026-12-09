import { AppError } from '../../core/common/errors/app-error';
import {
  applyExpensePayment,
  assertCancellable,
  removalOf,
  voidExpensePayment,
  type RemovableExpense,
} from './expense-rules';

const expense = (over: Partial<RemovableExpense> = {}): RemovableExpense => ({
  status: 'DRAFT',
  paidMinor: 0n,
  approvalId: null,
  purchaseOrderId: null,
  ...over,
});

describe('applyExpensePayment', () => {
  it('marks partial and full settlement', () => {
    expect(applyExpensePayment(1000n, 0n, 400n)).toEqual({
      paidMinor: 400n,
      status: 'PARTIALLY_PAID',
    });
    expect(applyExpensePayment(1000n, 400n, 600n)).toEqual({
      paidMinor: 1000n,
      status: 'PAID',
    });
  });

  it('refuses more than the remaining balance', () => {
    expect(() => applyExpensePayment(1000n, 400n, 601n)).toThrow(AppError);
  });
});

describe('removalOf', () => {
  it('deletes a draft that never went for approval', () => {
    expect(removalOf(expense(), 0)).toBe('DELETE');
  });

  it('cancels (keeps) a returned draft or rejected bill with approval history', () => {
    expect(removalOf(expense({ approvalId: 'a1' }), 0)).toBe('CANCEL');
    expect(
      removalOf(expense({ status: 'REJECTED', approvalId: 'a1' }), 0),
    ).toBe('CANCEL');
  });

  it.each([
    'SUBMITTED',
    'APPROVED',
    'PARTIALLY_PAID',
    'PAID',
    'CANCELLED',
  ] as const)('refuses %s', (status) => {
    expect(() => removalOf(expense({ status }), 0)).toThrow(AppError);
  });

  it('refuses purchase-order bills and recurring templates with copies', () => {
    expect(() => removalOf(expense({ purchaseOrderId: 'po' }), 0)).toThrow(
      AppError,
    );
    expect(() => removalOf(expense(), 2)).toThrow(AppError);
  });
});

describe('assertCancellable', () => {
  it('allows an approved bill with nothing paid', () => {
    expect(() =>
      assertCancellable(expense({ status: 'APPROVED' })),
    ).not.toThrow();
  });

  it('refuses paid money and other statuses', () => {
    expect(() =>
      assertCancellable(expense({ status: 'APPROVED', paidMinor: 1n })),
    ).toThrow(AppError);
    for (const status of [
      'DRAFT',
      'SUBMITTED',
      'PARTIALLY_PAID',
      'PAID',
    ] as const) {
      expect(() => assertCancellable(expense({ status }))).toThrow(AppError);
    }
  });
});

describe('voidExpensePayment (audit F-04)', () => {
  it('reopens a paid bill as partly paid or approved', () => {
    expect(voidExpensePayment('PAID', 10_000n, 4_000n)).toEqual({
      paidMinor: 6_000n,
      status: 'PARTIALLY_PAID',
    });
    expect(voidExpensePayment('PARTIALLY_PAID', 4_000n, 4_000n)).toEqual({
      paidMinor: 0n,
      status: 'APPROVED',
    });
  });

  it('refuses bills that are not paid', () => {
    expect(() => voidExpensePayment('CANCELLED', 0n, 1n)).toThrow();
  });
});
