import type { Prisma } from '../../../generated/prisma/client';
import type { SequenceService } from '../../../core/sequences/sequence.service';
import type { InvoiceSettlementService } from '../../finance-core/invoice-settlement.service';
import type { LedgerService } from '../../finance-core/ledger.service';
import type { FinanceSettingsService } from '../../finance-core/settings/finance-settings.service';
import { PaymentRecorder, type RecordPaymentInput } from './payment-recorder';

const day = (v: string) => new Date(`${v}T00:00:00.000Z`);

function setup(
  rules: { booksClosedUntil: Date | null; maxAdvanceMinor: bigint } = {
    booksClosedUntil: null,
    maxAdvanceMinor: 1_000n,
  },
) {
  const created = { id: 'pay-1', unallocatedMinor: 0n };
  const tx = {
    branch: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ id: 'b1', schoolId: 's1', code: 'MAIN' }),
    },
    payment: {
      create: jest.fn((args: { data: { unallocatedMinor: bigint } }) =>
        Promise.resolve({ ...created, ...args.data }),
      ),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ ...created, unallocatedMinor: 0n }),
    },
  } as unknown as Prisma.TransactionClient;
  const ledger = {
    lockStudent: jest.fn(),
    post: jest.fn(),
  } as unknown as LedgerService;
  const settlement = {
    openInvoices: jest.fn().mockResolvedValue([
      {
        id: 'jan',
        dueDate: day('2027-01-10'),
        createdAt: day('2027-01-01'),
        balanceMinor: 5_000n,
      },
    ]),
    allocate: jest.fn(),
    applyAdvance: jest.fn(),
  };
  const sequences = {
    next: jest.fn().mockResolvedValue(7),
  } as unknown as SequenceService;
  const finance = {
    rules: jest.fn().mockResolvedValue(rules),
  } as unknown as FinanceSettingsService;
  const recorder = new PaymentRecorder(
    ledger,
    settlement as unknown as InvoiceSettlementService,
    sequences,
    finance,
  );
  return { recorder, tx, settlement };
}

const input = (over: Partial<RecordPaymentInput> = {}): RecordPaymentInput => ({
  studentId: 'ali',
  branchId: 'b1',
  amountMinor: 5_000n,
  method: 'BANK',
  receivedOn: day('2027-01-05'),
  receivedById: 'cashier',
  ...over,
});

describe('PaymentRecorder', () => {
  it('refuses a payment dated inside closed books (audit F-12)', async () => {
    const { recorder, tx } = setup({
      booksClosedUntil: day('2026-12-31'),
      maxAdvanceMinor: 1_000n,
    });
    await expect(
      recorder.record(tx, input({ receivedOn: day('2026-12-20') })),
    ).rejects.toThrow(/Books are closed/);
    await expect(recorder.record(tx, input())).resolves.toBeDefined();
  });

  it('refuses an unconfirmed counter advance above the limit (audit F-05)', async () => {
    const { recorder, tx } = setup();
    await expect(
      recorder.record(
        tx,
        input({ amountMinor: 50_000n, advance: { confirmed: false } }),
      ),
    ).rejects.toThrow(/advance credit/);
    await expect(
      recorder.record(
        tx,
        input({ amountMinor: 50_000n, advance: { confirmed: true } }),
      ),
    ).resolves.toBeDefined();
    await expect(
      recorder.record(
        tx,
        input({ amountMinor: 5_500n, advance: { confirmed: false } }),
      ),
    ).resolves.toBeDefined();
  });

  it('spends a proof overpayment on other open invoices (audit F-11)', async () => {
    const { recorder, tx, settlement } = setup();
    await recorder.record(
      tx,
      input({
        amountMinor: 8_000n,
        proofId: 'proof-1',
        allocations: [{ invoiceId: 'jan', amountMinor: 5_000n }],
      }),
    );
    expect(settlement.applyAdvance).toHaveBeenCalledWith(tx, 'ali');
  });

  it('keeps a counter advance as credit (no auto-spend)', async () => {
    const { recorder, tx, settlement } = setup();
    await recorder.record(tx, input({ amountMinor: 5_500n }));
    expect(settlement.applyAdvance).not.toHaveBeenCalled();
  });
});
