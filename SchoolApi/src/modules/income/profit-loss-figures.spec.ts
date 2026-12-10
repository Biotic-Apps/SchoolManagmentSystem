import {
  buildProfitLoss,
  expensePaymentMovements,
  salaryPaidBetween,
} from './profit-loss-figures';

describe('buildProfitLoss (cash basis)', () => {
  const figures = buildProfitLoss({
    feeReceivedMinor: 950050n,
    feeRefundedMinor: 49950n,
    otherIncome: [{ name: 'Canteen rent', amountMinor: 250025n }],
    expensesPaid: [{ name: 'Utilities', amountMinor: 6234567n }],
    salariesPaidMinor: 9618000n,
    withheldMinor: 287075n,
  });

  it('nets refunds off fee collections', () => {
    expect(figures.lines).toContainEqual({
      section: 'INCOME',
      item: 'Fee refunds paid',
      amountMinor: -49950n,
    });
    expect(figures.totalIncomeMinor).toBe(950050n - 49950n + 250025n);
  });

  it('counts salaries paid plus deductions withheld, not approved net', () => {
    expect(figures.lines).toContainEqual({
      section: 'EXPENSE',
      item: 'Salary deductions withheld (tax, EOBI, other)',
      amountMinor: 287075n,
    });
    expect(figures.totalExpensesMinor).toBe(6234567n + 9618000n + 287075n);
    expect(figures.netMinor).toBe(
      figures.totalIncomeMinor - figures.totalExpensesMinor,
    );
  });

  it('leaves out empty refund and withholding lines', () => {
    const plain = buildProfitLoss({
      feeReceivedMinor: 100n,
      feeRefundedMinor: 0n,
      otherIncome: [],
      expensesPaid: [],
      salariesPaidMinor: 0n,
      withheldMinor: 0n,
    });
    expect(plain.lines.map((l) => l.item)).toEqual([
      'Fee collections',
      'Salaries paid',
    ]);
  });

  it('shows a withholding reversal (salary voided this month)', () => {
    const reversed = buildProfitLoss({
      feeReceivedMinor: 0n,
      feeRefundedMinor: 0n,
      otherIncome: [],
      expensesPaid: [],
      salariesPaidMinor: -1_963_000n,
      withheldMinor: -37_000n,
    });
    expect(reversed.lines).toContainEqual({
      section: 'EXPENSE',
      item: 'Salary deductions withheld (tax, EOBI, other)',
      amountMinor: -37_000n,
    });
    expect(reversed.totalExpensesMinor).toBe(-2_000_000n);
  });
});

describe('expensePaymentMovements (audit F-04/F-12)', () => {
  const day = (v: string) => new Date(`${v}T00:00:00.000Z`);
  const payment = (paidOn: string, voidedAt: Date | null) => ({
    amountMinor: 5_000n,
    paidOn: day(paidOn),
    voidedAt,
    expense: { categoryId: 'rent' },
  });

  it('books a void in the month it happened, not the month paid', () => {
    // Paid in November, voided 10-Dec 11:00 PKT.
    const p = payment('2026-11-20', new Date('2026-12-10T06:00:00Z'));
    expect(expensePaymentMovements([p], '2026-11-01', '2026-11-30')).toEqual([
      { key: 'rent', amountMinor: 5_000n },
    ]);
    expect(expensePaymentMovements([p], '2026-12-01', '2026-12-31')).toEqual([
      { key: 'rent', amountMinor: -5_000n },
    ]);
  });

  it('nets a payment paid and voided in the same range to zero', () => {
    const p = payment('2026-12-02', new Date('2026-12-03T06:00:00Z'));
    const moves = expensePaymentMovements([p], '2026-12-01', '2026-12-31');
    expect(moves.reduce((t, m) => t + m.amountMinor, 0n)).toBe(0n);
  });

  it('books a void made before a future payment date on that date', () => {
    // Dated 5-Jan-2027, voided 9-Dec-2026: neither month shows the payment.
    const p = payment('2027-01-05', new Date('2026-12-09T06:00:00Z'));
    expect(expensePaymentMovements([p], '2026-12-01', '2026-12-31')).toEqual(
      [],
    );
    const jan = expensePaymentMovements([p], '2027-01-01', '2027-01-31');
    expect(jan.reduce((t, m) => t + m.amountMinor, 0n)).toBe(0n);
  });

  it('uses the school day for the void (00:30 PKT on 1-Dec is December)', () => {
    const p = payment('2026-11-20', new Date('2026-11-30T19:30:00Z'));
    expect(expensePaymentMovements([p], '2026-11-01', '2026-11-30')).toEqual([
      { key: 'rent', amountMinor: 5_000n },
    ]);
  });
});

describe('salaryPaidBetween (voided salary payments)', () => {
  const day = (v: string) => new Date(`${v}T00:00:00.000Z`);
  const paid = (
    paidOn: string,
    voidedAt: Date | null,
    amountMinor = 7_000n,
  ) => ({
    amountMinor,
    paidOn: day(paidOn),
    voidedAt,
  });

  it('keeps a voided payment in its paid month and books the void when voided', () => {
    // Paid 25-Nov, voided 5-Dec 11:00 PKT; November stays as reported.
    const p = paid('2026-11-25', new Date('2026-12-05T06:00:00Z'));
    expect(salaryPaidBetween([p], '2026-11-01', '2026-11-30')).toBe(7_000n);
    expect(salaryPaidBetween([p], '2026-12-01', '2026-12-31')).toBe(-7_000n);
  });

  it('nets a payment paid and voided in the same range to zero', () => {
    const p = paid('2026-12-02', new Date('2026-12-03T06:00:00Z'));
    const kept = paid('2026-12-04', null, 3_000n);
    expect(salaryPaidBetween([p, kept], '2026-12-01', '2026-12-31')).toBe(
      3_000n,
    );
  });

  it('uses the school day for the void (00:30 PKT on 1-Dec is December)', () => {
    const p = paid('2026-11-20', new Date('2026-11-30T19:30:00Z'));
    expect(salaryPaidBetween([p], '2026-11-01', '2026-11-30')).toBe(7_000n);
    expect(salaryPaidBetween([p], '2026-12-01', '2026-12-31')).toBe(-7_000n);
  });
});
