import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { ClientRequestService } from '../../../core/idempotency/client-request.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type { FinanceSettingsService } from '../../finance-core/settings/finance-settings.service';
import type { PayrollAccess } from '../payroll-access.service';
import type { RunViewService } from '../runs/run-view.service';
import { runStatusAfterVoid } from './line-payment';
import { PayrollPaymentVoidService } from './payment-void.service';
import { PayrollPaymentsService } from './payroll-payments.service';

const RUN = {
  id: 'run-1',
  schoolId: 'school-1',
  branchId: 'branch-1',
  status: 'PAID',
};
const scope = {} as Scope;
const user = (id: string, activeRole = 'PRINCIPAL') =>
  ({ id, activeRole }) as unknown as AuthUser;

describe('salary payment idempotency (audit F-04)', () => {
  it('returns the run without paying again for a repeated clientRequestId', async () => {
    const transaction = jest.fn();
    const view = { one: jest.fn().mockResolvedValue({ id: RUN.id }) };
    const service = new PayrollPaymentsService(
      { $transaction: transaction } as unknown as PrismaService,
      { run: jest.fn().mockResolvedValue(RUN) } as unknown as PayrollAccess,
      view as unknown as RunViewService,
      {
        seen: jest.fn().mockResolvedValue('payment-1'),
      } as unknown as ClientRequestService,
      { stage: jest.fn() } as unknown as AuditService,
      { assertOpen: jest.fn() } as unknown as FinanceSettingsService,
    );
    await expect(
      service.pay(user('acc-1'), scope, RUN.id, {
        staffId: 'staff-1',
        amountMinor: 2500000,
        method: 'CASH',
        paidOn: '2026-12-01',
        clientRequestId: 'retry-key-123',
      }),
    ).resolves.toEqual({ id: RUN.id });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('salary payment books lock (audit F-12)', () => {
  it('refuses a salary payment dated inside closed books', async () => {
    const transaction = jest.fn();
    const assertOpen = jest
      .fn()
      .mockRejectedValue(new Error('Books are closed up to 2026-11-30'));
    const service = new PayrollPaymentsService(
      { $transaction: transaction } as unknown as PrismaService,
      { run: jest.fn().mockResolvedValue(RUN) } as unknown as PayrollAccess,
      { one: jest.fn() } as unknown as RunViewService,
      {
        seen: jest.fn().mockResolvedValue(null),
      } as unknown as ClientRequestService,
      { stage: jest.fn() } as unknown as AuditService,
      { assertOpen } as unknown as FinanceSettingsService,
    );
    await expect(
      service.pay(user('acc-1'), scope, RUN.id, {
        staffId: 'staff-1',
        amountMinor: 2500000,
        method: 'CASH',
        paidOn: '2026-11-28',
        clientRequestId: 'pay-key-123',
      }),
    ).rejects.toThrow('Books are closed');
    expect(assertOpen).toHaveBeenCalledWith(
      RUN.branchId,
      new Date('2026-11-28T00:00:00.000Z'),
      'a salary payment',
    );
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('salary payment void (audit F-04)', () => {
  function setup(payment: Record<string, unknown>) {
    const tx = {
      $queryRaw: jest.fn(),
      payrollRun: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(RUN),
        update: jest.fn(),
      },
      payrollPayment: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payrollLine: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'line-1',
          netMinor: 5000000n,
          paidMinor: 5000000n,
        }),
        update: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          { status: 'PARTIALLY_PAID', paidMinor: 2500000n },
          { status: 'PAID', paidMinor: 0n },
        ]),
      },
    };
    const prisma = {
      payrollPayment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'pay-2',
          runId: RUN.id,
          lineId: 'line-1',
          staffId: 'staff-1',
          amountMinor: 2500000n,
          paidById: 'acc-1',
          voidedAt: null,
          ...payment,
        }),
      },
      staff: {
        findUnique: jest.fn().mockResolvedValue({ userId: 'teacher-1' }),
      },
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    };
    const service = new PayrollPaymentVoidService(
      prisma as unknown as PrismaService,
      { run: jest.fn().mockResolvedValue(RUN) } as unknown as PayrollAccess,
      {
        one: jest.fn().mockResolvedValue({ id: RUN.id }),
      } as unknown as RunViewService,
      { stage: jest.fn() } as unknown as AuditService,
    );
    return { service, tx };
  }

  it('voids a duplicate payment and restores the line and run status', async () => {
    const { service, tx } = setup({});
    await service.void(
      user('principal-1'),
      scope,
      RUN.id,
      'pay-2',
      'Double click',
    );
    const [voided] = tx.payrollPayment.updateMany.mock.calls[0] as [
      { where: unknown; data: Record<string, unknown> },
    ];
    expect(voided.where).toEqual({ id: 'pay-2', voidedAt: null });
    expect(voided.data).toMatchObject({
      voidedById: 'principal-1',
      voidReason: 'Double click',
    });
    expect(tx.payrollLine.update).toHaveBeenCalledWith({
      where: { id: 'line-1' },
      data: { paidMinor: 2500000n, status: 'PARTIALLY_PAID' },
    });
    expect(tx.payrollRun.update).toHaveBeenCalledWith({
      where: { id: RUN.id },
      data: { status: 'PARTIALLY_PAID', version: { increment: 1 } },
    });
  });

  it('refuses the person who recorded the payment, and a voided payment', async () => {
    await expect(
      setup({}).service.void(user('acc-1'), scope, RUN.id, 'pay-2', 'Mistake'),
    ).rejects.toThrow('another approver must void it');
    await expect(
      setup({ voidedAt: new Date() }).service.void(
        user('principal-1'),
        scope,
        RUN.id,
        'pay-2',
        'Mistake',
      ),
    ).rejects.toThrow('already voided');
    await expect(
      setup({ runId: 'other-run' }).service.void(
        user('principal-1'),
        scope,
        RUN.id,
        'pay-2',
        'Mistake',
      ),
    ).rejects.toThrow('Payment not found');
  });

  it('derives the run status after a void', () => {
    expect(
      runStatusAfterVoid([
        { status: 'PAID', paidMinor: 100n },
        { status: 'PAID', paidMinor: 0n },
      ]),
    ).toBe('PAID');
    expect(
      runStatusAfterVoid([
        { status: 'UNPAID', paidMinor: 0n },
        { status: 'PARTIALLY_PAID', paidMinor: 50n },
      ]),
    ).toBe('PARTIALLY_PAID');
    // A zero-net line is PAID without money; nothing else paid → APPROVED.
    expect(
      runStatusAfterVoid([
        { status: 'UNPAID', paidMinor: 0n },
        { status: 'PAID', paidMinor: 0n },
      ]),
    ).toBe('APPROVED');
  });
});
