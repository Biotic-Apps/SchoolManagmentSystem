import {
  billedInvoicesWhere,
  collectedPaymentsWhere,
  collectionFigures,
} from './collection-figures';

describe('collection figures (audit F-14)', () => {
  it('nets refunds off received payments', () => {
    expect(collectionFigures(850000n, 50000n)).toEqual({
      grossMinor: 850000n,
      refundedMinor: 50000n,
      netMinor: 800000n,
    });
  });

  it('bills issued invoices of the period and period-less ones by issue date', () => {
    const where = billedInvoicesWhere('2026-02');
    expect(where.status).toEqual({ notIn: ['DRAFT', 'CANCELLED'] });
    expect(where.OR).toEqual([
      { period: '2026-02' },
      {
        period: null,
        issueDate: {
          gte: new Date('2026-02-01T00:00:00Z'),
          lte: new Date('2026-02-28T00:00:00Z'),
        },
      },
    ]);
  });

  it('counts payments that are not reversed', () => {
    const day = new Date('2026-12-09T00:00:00Z');
    expect(collectedPaymentsWhere(day)).toEqual({
      status: { not: 'REVERSED' },
      receivedOn: day,
    });
  });
});
