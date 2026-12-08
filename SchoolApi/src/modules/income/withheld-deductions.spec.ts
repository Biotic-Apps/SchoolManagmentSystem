import { parseDate } from '../../core/common/dates';
import {
  settledOn,
  withheldBetween,
  withheldOfLine,
  type SettledLine,
} from './withheld-deductions';

const line = (over: Partial<SettledLine> = {}): SettledLine => ({
  basicMinor: 2_000_000n,
  allowancesMinor: 0n,
  overtimeMinor: 0n,
  leaveDeductionMinor: 0n,
  deductionsMinor: 37_000n,
  detail: {},
  status: 'PAID',
  netMinor: 1_963_000n,
  payments: [{ paidOn: parseDate('2026-12-28') }],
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

describe('settledOn', () => {
  it('is the last payment date once fully paid', () => {
    expect(
      settledOn(
        line({
          payments: [
            { paidOn: parseDate('2026-12-31') },
            { paidOn: parseDate('2027-01-02') },
          ],
        }),
      ),
    ).toBe('2027-01-02');
  });

  it('is unset while salary is still owed', () => {
    expect(settledOn(line({ status: 'PARTIALLY_PAID' }))).toBeNull();
  });

  it('is the approval day (school time zone) for a zero-net line', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in Karachi.
    expect(
      settledOn(
        line({
          netMinor: 0n,
          payments: [],
          run: { approvedAt: new Date('2026-12-31T20:00:00Z') },
        }),
      ),
    ).toBe('2027-01-01');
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
});
