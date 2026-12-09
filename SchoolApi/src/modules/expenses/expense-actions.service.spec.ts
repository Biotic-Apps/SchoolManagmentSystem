import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { ClientRequestService } from '../../core/idempotency/client-request.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { FinanceSettingsService } from '../finance-core/settings/finance-settings.service';
import { ExpenseActionsService } from './expense-actions.service';
import type { ExpenseReader } from './expense-reader';
import type { ExpenseSubmission } from './expense-submission';

const expense = {
  id: 'exp',
  schoolId: 's1',
  branchId: 'b1',
  amountMinor: 50_000n,
  paidMinor: 50_000n,
  status: 'PAID',
};
const payment = {
  id: 'pay',
  expenseId: 'exp',
  amountMinor: 25_000n,
  paidById: 'cashier',
  voidedAt: null,
};

function setup(seen: string | undefined = undefined) {
  const tx = {
    $queryRaw: jest.fn(),
    expense: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(expense),
      update: jest.fn(),
    },
    expensePayment: {
      findFirst: jest.fn().mockResolvedValue(payment),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({ id: 'new', expenseId: 'exp' }),
    },
  };
  const prisma = {
    $transaction: (fn: (t: typeof tx) => unknown) => Promise.resolve(fn(tx)),
  } as unknown as PrismaService;
  const reader = {
    findManaged: jest.fn().mockResolvedValue(expense),
    viewById: jest.fn().mockResolvedValue({ id: 'exp' }),
  } as unknown as ExpenseReader;
  const requests = {
    seen: jest.fn().mockResolvedValue(seen),
    remember: jest.fn(),
  } as unknown as ClientRequestService;
  const finance = {
    assertOpen: jest.fn(),
  } as unknown as FinanceSettingsService;
  const service = new ExpenseActionsService(
    prisma,
    reader,
    {} as ExpenseSubmission,
    { stage: jest.fn() } as unknown as AuditService,
    requests,
    finance,
  );
  return { service, tx, finance };
}

const scope = {} as Scope;

describe('ExpenseActionsService (audit F-04)', () => {
  it('a repeated payment POST with the same clientRequestId pays once', async () => {
    const { service, tx } = setup('pay');
    await service.pay({ id: 'cashier' } as AuthUser, scope, 'exp', {
      amountMinor: 25_000,
      method: 'CASH',
      paidOn: '2026-12-01',
      clientRequestId: 'retry-key-1',
    });
    expect(tx.expensePayment.create).not.toHaveBeenCalled();
  });

  it('checks the period lock before paying (audit F-12)', async () => {
    const { service, finance } = setup();
    (finance.assertOpen as jest.Mock).mockRejectedValue(
      new Error('Books are closed'),
    );
    await expect(
      service.pay({ id: 'cashier' } as AuthUser, scope, 'exp', {
        amountMinor: 1,
        method: 'CASH',
        paidOn: '2026-11-01',
      }),
    ).rejects.toThrow('Books are closed');
  });

  it('voids a payment: bill reopens, row keeps who and why', async () => {
    const { service, tx } = setup();
    await service.voidPayment(
      { id: 'principal' } as AuthUser,
      scope,
      'exp',
      'pay',
      'Double entry',
    );
    expect(tx.expensePayment.updateMany).toHaveBeenCalledWith({
      where: { id: 'pay', voidedAt: null },
      data: expect.objectContaining({
        voidedById: 'principal',
        voidReason: 'Double entry',
      }) as object,
    });
    expect(tx.expense.update).toHaveBeenCalledWith({
      where: { id: 'exp' },
      data: { paidMinor: 25_000n, status: 'PARTIALLY_PAID' },
    });
  });

  it('the person who recorded a payment cannot void it', async () => {
    const { service, tx } = setup();
    await expect(
      service.voidPayment(
        { id: 'cashier' } as AuthUser,
        scope,
        'exp',
        'pay',
        'Oops',
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(tx.expensePayment.updateMany).not.toHaveBeenCalled();
  });
});
