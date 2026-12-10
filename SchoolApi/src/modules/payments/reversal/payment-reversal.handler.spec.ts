import type { ApprovalRequest } from '../../../generated/prisma/client';
import type { ApprovalHandlerRegistry } from '../../../core/approvals/approval-handler.registry';
import type { AuditService } from '../../../core/audit/audit.service';
import type { NotificationService } from '../../../core/notifications/notification.service';
import type { InvoiceSettlementService } from '../../finance-core/invoice-settlement.service';
import type { LedgerService } from '../../finance-core/ledger.service';
import type { FinanceSettingsService } from '../../finance-core/settings/finance-settings.service';
import type { SchoolPeopleService } from '../../school-day/school-people.service';
import { PaymentReversalHandler } from './payment-reversal.handler';
import { paymentReversedMessage } from './payment-reversed-message';

describe('PaymentReversalHandler', () => {
  const payment = {
    id: 'p1',
    schoolId: 's1',
    branchId: 'b1',
    studentId: 'st1',
    receiptNo: 'RCT-7',
    amountMinor: 500_000n,
    unallocatedMinor: 0n,
    currency: 'PKR',
    status: 'REVERSAL_PENDING',
    receivedOn: new Date('2026-12-01'),
    reversalReason: 'Bounced cheque',
    allocations: [{ invoiceId: 'i1', amountMinor: 500_000n, reversed: false }],
  };

  function setup() {
    const tx = {
      payment: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(payment),
        update: jest.fn().mockResolvedValue({}),
      },
      ledgerEntry: { findFirst: jest.fn().mockResolvedValue({ id: 'e1' }) },
      approvalStep: { findFirst: jest.fn().mockResolvedValue(null) },
      student: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ firstName: 'Zainab', lastName: 'Ali' }),
      },
    };
    const ledger = {
      lockStudent: jest.fn().mockResolvedValue(undefined),
      post: jest.fn().mockResolvedValue(undefined),
      balance: jest.fn().mockResolvedValue(500_000n),
    };
    const settlement = {
      releasePayment: jest.fn().mockResolvedValue(['i1']),
      applyAdvance: jest.fn().mockResolvedValue(undefined),
    };
    const people = { guardianUserIds: jest.fn().mockResolvedValue(['g1']) };
    const notifications = { notifyInTx: jest.fn().mockResolvedValue('o1') };
    const handler = new PaymentReversalHandler(
      { register: jest.fn() } as unknown as ApprovalHandlerRegistry,
      ledger as unknown as LedgerService,
      settlement as unknown as InvoiceSettlementService,
      { stage: jest.fn() } as unknown as AuditService,
      {
        assertOpen: jest.fn().mockResolvedValue(undefined),
      } as unknown as FinanceSettingsService,
      people as unknown as SchoolPeopleService,
      notifications as unknown as NotificationService,
    );
    return { handler, tx, ledger, people, notifications };
  }

  it('alerts the guardians in the transaction with receipt and new balance', async () => {
    const { handler, tx, ledger, people, notifications } = setup();
    await handler.onApproved(
      { id: 'r1', entityId: 'p1' } as ApprovalRequest,
      tx as never,
    );
    expect(ledger.balance).toHaveBeenCalledWith('st1', tx);
    expect(people.guardianUserIds).toHaveBeenCalledWith(['st1']);
    expect(notifications.notifyInTx).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        userIds: ['g1'],
        category: 'FEE',
        title: 'Fee payment reversed',
        channels: ['PUSH', 'SMS'],
      }),
    );
    const [, input] = notifications.notifyInTx.mock.calls[0] as [
      unknown,
      { body: string; data: Record<string, unknown> },
    ];
    expect(input.data).toMatchObject({ paymentId: 'p1', receiptNo: 'RCT-7' });
    expect(input.body).toContain('RCT-7');
    expect(input.body).toContain('Zainab Ali');
    expect(input.body).toContain('Balance due now PKR 5,000.00');
  });

  it('does not notify when the reversal is declined', async () => {
    const { handler, tx, notifications } = setup();
    Object.assign(tx.payment, { updateMany: jest.fn() });
    await handler.onRejected(
      { id: 'r1', entityId: 'p1', status: 'REJECTED' } as ApprovalRequest,
      tx as never,
    );
    expect(notifications.notifyInTx).not.toHaveBeenCalled();
  });
});

describe('paymentReversedMessage', () => {
  const facts = {
    studentName: 'Ali',
    amountMinor: 100_000n,
    currency: 'PKR',
    receiptNo: 'R1',
  };

  it('states the reversed amount and receipt', () => {
    const { title, body } = paymentReversedMessage({
      ...facts,
      balanceMinor: 0n,
    });
    expect(title).toBe('Fee payment reversed');
    expect(body).toContain('PKR 1,000.00');
    expect(body).toContain('receipt R1');
    expect(body).toContain('No dues left.');
  });

  it('mentions remaining advance credit', () => {
    const { body } = paymentReversedMessage({
      ...facts,
      balanceMinor: -5_000n,
    });
    expect(body).toContain('advance credit PKR 50.00');
  });
});
