import type { Prisma } from '../../generated/prisma/client';
import type { SequenceService } from '../../core/sequences/sequence.service';
import type { InvoiceSettlementService } from './invoice-settlement.service';
import {
  InvoiceLedgerService,
  type NewInvoice,
} from './invoice-ledger.service';
import type { LedgerPosting, LedgerService } from './ledger.service';

const input = (overrides: Partial<NewInvoice> = {}): NewInvoice => ({
  schoolId: 'school',
  branchId: 'branch',
  sessionId: 'session',
  studentId: 'student',
  period: '2027-01',
  source: 'GENERATED',
  dueDate: new Date('2027-01-10'),
  lines: [
    { feeHeadId: 'tuition', description: 'Tuition', amountMinor: 500_000n },
    { feeHeadId: 'lab', description: 'Lab', amountMinor: 70_050n },
  ],
  concessions: [{ concessionId: 'c1', amountMinor: 50_000n }],
  ...overrides,
});

function setup() {
  const create = jest.fn((args: { data: Record<string, unknown> }) =>
    Promise.resolve({ id: 'inv', ...args.data }),
  );
  const tx = {
    branch: { findUniqueOrThrow: jest.fn().mockResolvedValue({ code: 'QA' }) },
    invoice: { create },
  } as unknown as Prisma.TransactionClient;
  const sequences = {
    next: jest.fn().mockResolvedValue(1),
  } as unknown as SequenceService;
  const service = new InvoiceLedgerService(
    {} as LedgerService,
    {} as InvoiceSettlementService,
    sequences,
  );
  return { service, tx, create };
}

describe('InvoiceLedgerService.create', () => {
  it('takes the sibling discount off the total (matches invoices_amounts_check)', async () => {
    const { service, tx, create } = setup();
    await service.create(tx, input({ siblingDiscountMinor: 52_005n }));
    const data = create.mock.calls[0][0].data;
    expect(data.subtotalMinor).toBe(570_050n);
    expect(data.concessionMinor).toBe(50_000n);
    expect(data.siblingDiscountMinor).toBe(52_005n);
    // total = subtotal - concession - sibling discount + late fee (0 on create)
    expect(data.totalMinor).toBe(570_050n - 50_000n - 52_005n);
  });

  it('defaults the sibling discount to 0', async () => {
    const { service, tx, create } = setup();
    await service.create(tx, input());
    const data = create.mock.calls[0][0].data;
    expect(data.siblingDiscountMinor).toBe(0n);
    expect(data.totalMinor).toBe(520_050n);
  });

  it('rejects a sibling discount larger than the amount after concessions', async () => {
    const { service, tx, create } = setup();
    await expect(
      service.create(tx, input({ siblingDiscountMinor: 520_051n })),
    ).rejects.toThrow('Sibling discount exceeds');
    await expect(
      service.create(tx, input({ siblingDiscountMinor: -1n })),
    ).rejects.toThrow('Sibling discount exceeds');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('InvoiceLedgerService.issue', () => {
  it('posts the sibling discount as its own CONCESSION so the ledger matches the total', async () => {
    const draft = {
      id: 'inv',
      invoiceNo: 'INV-QA-202701-0001',
      schoolId: 'school',
      branchId: 'branch',
      studentId: 'student',
      status: 'DRAFT',
      dueDate: new Date('2099-01-10'),
      subtotalMinor: 570_050n,
      concessionMinor: 50_000n,
      siblingDiscountMinor: 52_005n,
      lateFeeMinor: 0n,
      totalMinor: 468_045n,
      paidMinor: 0n,
    };
    const tx = {
      invoice: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(draft),
        update: jest.fn().mockResolvedValue(draft),
      },
    } as unknown as Prisma.TransactionClient;
    const posted: LedgerPosting[] = [];
    const ledger = {
      lockStudent: jest.fn(),
      post: jest.fn((_tx: unknown, rows: LedgerPosting[]) => {
        posted.push(...rows.filter((r) => r.amountMinor !== 0n));
        return Promise.resolve();
      }),
    } as unknown as LedgerService;
    const settlement = {
      applyAdvance: jest.fn(),
    } as unknown as InvoiceSettlementService;
    const service = new InvoiceLedgerService(
      ledger,
      settlement,
      {} as SequenceService,
    );

    await service.issue(tx, 'inv', 'actor');

    const net = posted.reduce((sum, r) => sum + r.amountMinor, 0n);
    expect(net).toBe(draft.totalMinor);
    expect(posted).toContainEqual(
      expect.objectContaining({
        type: 'CONCESSION',
        amountMinor: -52_005n,
        reason: 'Sibling discount',
      }),
    );
  });
});
