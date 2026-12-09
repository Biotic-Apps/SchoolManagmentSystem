import { collectionRows } from './fees-collection';

describe('collectionRows (audit F-14)', () => {
  const names = new Map([
    ['u1', 'Cashier'],
    ['u2', 'Accountant'],
  ]);

  it('lists refunds as negative rows and totals received, refunded and net', () => {
    const rows = collectionRows(
      [
        {
          date: '2026-12-02',
          method: 'CASH',
          userId: 'u1',
          count: 2,
          amountMinor: 500000n,
        },
        {
          date: '2026-12-01',
          method: 'BANK',
          userId: 'u1',
          count: 1,
          amountMinor: 350000n,
        },
      ],
      [
        {
          date: '2026-12-03',
          method: 'CASH',
          userId: 'u2',
          count: 1,
          amountMinor: 50000n,
        },
      ],
      names,
    );
    expect(rows.map((r) => [r.date, r.type, r.amount])).toEqual([
      ['2026-12-01', 'Received', 350000n],
      ['2026-12-02', 'Received', 500000n],
      ['2026-12-03', 'Refund', -50000n],
      ['Total received', null, 850000n],
      ['Total refunded', null, -50000n],
      ['Net collected', null, 800000n],
    ]);
    expect(rows[2].cashier).toBe('Accountant');
    expect(rows[3].payments).toBe(3);
  });

  it('omits the refund total when nothing was refunded', () => {
    const rows = collectionRows(
      [
        {
          date: '2026-12-01',
          method: 'CASH',
          userId: 'u1',
          count: 1,
          amountMinor: 100n,
        },
      ],
      [],
      names,
    );
    expect(rows.map((r) => r.date)).toEqual([
      '2026-12-01',
      'Total received',
      'Net collected',
    ]);
  });
});
