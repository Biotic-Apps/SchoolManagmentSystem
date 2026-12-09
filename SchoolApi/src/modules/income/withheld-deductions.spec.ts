import { parseDate } from '../../core/common/dates';
import {
  withheldBetween,
  withheldMovements,
  withheldOfLine,
  type SettledLine,
} from './withheld-deductions';

const pay = (
  amountMinor: bigint,
  paidOn: string,
  voidedAt: string | null = null,
) => ({
  amountMinor,
  paidOn: parseDate(paidOn),
  voidedAt: voidedAt ? new Date(voidedAt) : null,
});

const line = (over: Partial<SettledLine> = {}): SettledLine => ({
  basicMinor: 2_000_000n,
  allowancesMinor: 0n,
  overtimeMinor: 0n,
  leaveDeductionMinor: 0n,
  deductionsMinor: 37_000n,
  detail: {},
  netMinor: 1_963_000n,
  payments: [pay(1_963_000n, '2026-12-28')],
  run: { approvedAt: new Date('2026-12-27T06:00:00Z') },
  ...over,
});

// Helper of the QA audit: Rs 25,000 deducted from Rs 20,000 pay, net 0.
const helperDec = line({
  deductionsMinor: 2_500_000n,
  netMinor: 0n,
  payments: [],
  detail: { uncappedNetMinor: -500_000 },
});
const helperJan = line({
  deductionsMinor: 2_500_000n,
  netMinor: 0n,
  payments: [],
  run: { approvedAt: new Date('2027-01-30T06:00:00Z') },
  detail: {
    uncappedNetMinor: -1_000_000,
    adjustments: [
      {
        id: 'c',
        kind: 'DEDUCTION',
        amountMinor: 500_000,
        reason:
          "Carried forward from 2026-12: deductions were more than that month's pay",
      },
    ],
  },
});

describe('withheldOfLine', () => {
  it('counts the structure deductions when the pay covers them', () => {
    expect(withheldOfLine(line())).toBe(37_000n);
  });

  it('counts only what the pay could cover (the rest carries)', () => {
    expect(withheldOfLine(helperDec)).toBe(2_000_000n);
  });

  it('counts deductions carried in from last month when recovered', () => {
    expect(
      withheldOfLine(
        line({
          basicMinor: 5_000_000n,
          deductionsMinor: 2_500_000n,
          detail: {
            adjustments: [
              {
                id: 'c',
                kind: 'DEDUCTION',
                amountMinor: 500_000,
                reason: 'Carried forward from 2026-12: …',
              },
            ],
          },
        }),
      ),
    ).toBe(3_000_000n);
    expect(withheldOfLine(helperJan)).toBe(2_000_000n);
  });

  it('does not count advances or fines as withheld cost', () => {
    expect(
      withheldOfLine(
        line({
          detail: {
            adjustments: [
              { id: 'a', kind: 'ADVANCE', amountMinor: 200_000, reason: 'x' },
            ],
          },
        }),
      ),
    ).toBe(37_000n);
  });

  it('uses bonus and overtime, net of leave, as the pay available', () => {
    expect(
      withheldOfLine(
        line({
          basicMinor: 100_000n,
          overtimeMinor: 50_000n,
          leaveDeductionMinor: 20_000n,
          deductionsMinor: 500_000n,
          detail: {
            adjustments: [
              { id: 'b', kind: 'BONUS', amountMinor: 10_000, reason: 'x' },
            ],
          },
        }),
      ),
    ).toBe(140_000n);
  });
});

describe('withheldMovements', () => {
  it('books on the day the payment that settles the line was made', () => {
    expect(
      withheldMovements(
        line({
          payments: [
            pay(963_000n, '2026-12-31'),
            pay(1_000_000n, '2027-01-02'),
          ],
        }),
      ),
    ).toEqual([{ day: '2027-01-02', amountMinor: 37_000n }]);
  });

  it('books nothing while salary is still owed', () => {
    expect(
      withheldMovements(line({ payments: [pay(1_000_000n, '2026-12-28')] })),
    ).toEqual([]);
  });

  it('is the approval day (school time zone) for a zero-net line', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in Karachi.
    expect(
      withheldMovements(
        line({
          netMinor: 0n,
          payments: [],
          run: { approvedAt: new Date('2026-12-31T20:00:00Z') },
        }),
      ),
    ).toEqual([{ day: '2027-01-01', amountMinor: 37_000n }]);
  });

  it('books a void as a reversal in the void month (school time)', () => {
    // Voided 19:30 UTC 31 Jan = 1 Feb in Karachi.
    expect(
      withheldMovements(
        line({
          payments: [pay(1_963_000n, '2026-12-28', '2027-01-31T19:30:00Z')],
        }),
      ),
    ).toEqual([
      { day: '2026-12-28', amountMinor: 37_000n },
      { day: '2027-02-01', amountMinor: -37_000n },
    ]);
  });

  it('books again when the voided salary is paid again', () => {
    expect(
      withheldMovements(
        line({
          payments: [
            pay(1_963_000n, '2026-12-28', '2027-01-10T06:00:00Z'),
            pay(1_963_000n, '2027-01-12'),
          ],
        }),
      ),
    ).toEqual([
      { day: '2026-12-28', amountMinor: 37_000n },
      { day: '2027-01-10', amountMinor: -37_000n },
      { day: '2027-01-12', amountMinor: 37_000n },
    ]);
  });

  it('ignores a void that still leaves the line fully paid', () => {
    // Duplicate payment voided: the line stays settled.
    expect(
      withheldMovements(
        line({
          payments: [
            pay(1_963_000n, '2026-12-28'),
            pay(1_963_000n, '2026-12-28', '2027-01-05T06:00:00Z'),
          ],
        }),
      ),
    ).toEqual([{ day: '2026-12-28', amountMinor: 37_000n }]);
  });
});

describe('withheldBetween', () => {
  const lines = [line(), helperDec];

  it('counts each line once, in the range its salary was settled', () => {
    expect(withheldBetween(lines, '2026-12-01', '2026-12-31')).toBe(2_037_000n);
    // Before the run was approved or paid: nothing withheld yet.
    expect(withheldBetween(lines, '2026-12-01', '2026-12-07')).toBe(0n);
    expect(withheldBetween(lines, '2026-12-28', '2026-12-28')).toBe(37_000n);
    expect(withheldBetween([helperJan], '2027-01-01', '2027-01-31')).toBe(
      2_000_000n,
    );
  });

  it('keeps a closed month unchanged when its payment is voided later', () => {
    const voided = line({
      payments: [pay(1_963_000n, '2026-12-28', '2027-01-15T06:00:00Z')],
    });
    expect(withheldBetween([voided], '2026-12-01', '2026-12-31')).toBe(37_000n);
    expect(withheldBetween([voided], '2027-01-01', '2027-01-31')).toBe(
      -37_000n,
    );
    expect(withheldBetween([voided], '2026-12-01', '2027-01-31')).toBe(0n);
  });
});
