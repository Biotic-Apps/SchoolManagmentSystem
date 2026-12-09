import type { Invoice, Prisma } from '../../../generated/prisma/client';
import type { SequenceService } from '../../../core/sequences/sequence.service';
import type { InvoiceSettlementService } from '../../finance-core/invoice-settlement.service';
import { InvoiceLedgerService } from '../../finance-core/invoice-ledger.service';
import type { LedgerService } from '../../finance-core/ledger.service';
import { restockCancelledSale, restockLines } from './sale-restock';

const invoice = {
  id: 'inv',
  invoiceNo: 'INV-QA-202612-0001',
  schoolId: 'school',
  branchId: 'branch',
};

function txWith(sums: { itemId: string; quantity: number }[]) {
  const create = jest.fn().mockResolvedValue({});
  const tx = {
    stockMovement: {
      groupBy: jest.fn().mockResolvedValue(
        sums.map((s) => ({
          itemId: s.itemId,
          _sum: { quantity: s.quantity },
        })),
      ),
      findFirst: jest
        .fn()
        .mockResolvedValue({ createdById: 'cashier', studentId: 'student' }),
      create,
    },
  } as unknown as Prisma.TransactionClient;
  return { tx, create };
}

describe('store sale restock on cancel (audit F-10)', () => {
  it('returns only items still net-issued', () => {
    expect(
      restockLines([
        { itemId: 'shirt', quantity: -2 },
        { itemId: 'book', quantity: 0 },
      ]),
    ).toEqual([{ itemId: 'shirt', quantity: 2 }]);
  });

  it('posts a positive ADJUST per item tagged with the sale', async () => {
    const { tx, create } = txWith([{ itemId: 'shirt', quantity: -2 }]);
    await restockCancelledSale(tx, invoice, 'principal');
    const [{ data }] = create.mock.calls[0] as [{ data: object }];
    expect(data).toMatchObject({
      branchId: 'branch',
      itemId: 'shirt',
      type: 'ADJUST',
      quantity: 2,
      refType: 'Sale',
      refId: 'inv',
      studentId: 'student',
      createdById: 'principal',
    });
  });

  it('does nothing twice (already restocked)', async () => {
    const { tx, create } = txWith([{ itemId: 'shirt', quantity: 0 }]);
    await restockCancelledSale(tx, invoice, null);
    expect(create).not.toHaveBeenCalled();
  });

  it('InvoiceLedgerService.cancel restocks SALE invoices only', async () => {
    for (const source of ['SALE', 'GENERATED'] as const) {
      const row = {
        ...invoice,
        studentId: 'student',
        status: 'ISSUED',
        source,
        paidMinor: 0n,
        totalMinor: 1000n,
      } as unknown as Invoice;
      const { tx, create } = txWith([{ itemId: 'shirt', quantity: -1 }]);
      Object.assign(tx, {
        invoice: {
          findUniqueOrThrow: jest.fn().mockResolvedValue(row),
          update: jest.fn().mockResolvedValue(row),
        },
      });
      const ledger = {
        lockStudent: jest.fn(),
        post: jest.fn(),
      } as unknown as LedgerService;
      const service = new InvoiceLedgerService(
        ledger,
        {} as InvoiceSettlementService,
        {} as SequenceService,
      );
      await service.cancel(tx, 'inv', 'wrong student', 'principal');
      expect(create).toHaveBeenCalledTimes(source === 'SALE' ? 1 : 0);
    }
  });
});
