import type { Prisma } from '../../generated/prisma/client';
import type { InvoiceLedgerService } from './invoice-ledger.service';
import { LeaverInvoicesService } from './leaver-invoices.service';

describe('LeaverInvoicesService (audit F-07)', () => {
  it('cancels later drafts and lists later issued invoices', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'jan-draft', status: 'DRAFT' },
      { id: 'feb-issued', status: 'ISSUED' },
    ]);
    const tx = { invoice: { findMany } } as unknown as Prisma.TransactionClient;
    const cancel = jest.fn().mockResolvedValue(undefined);
    const service = new LeaverInvoicesService({
      cancel,
    } as unknown as InvoiceLedgerService);

    const result = await service.afterLeaving(
      tx,
      'ali',
      new Date('2026-12-31T00:00:00.000Z'),
      'actor',
    );

    const where = (findMany.mock.calls[0] as [{ where: object }])[0].where;
    expect(where).toMatchObject({
      studentId: 'ali',
      source: 'GENERATED',
      period: { gte: '2027-01' },
      paidMinor: 0n,
    });
    expect(cancel).toHaveBeenCalledWith(
      tx,
      'jan-draft',
      'Student left the school',
      'actor',
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      cancelledIds: ['jan-draft'],
      openIds: ['feb-issued'],
    });
  });
});
