import { parseLineDetail } from '../calculation/line-detail';
import { buildBreakdown } from './breakdown';

const line = {
  basicMinor: 2_000_000n,
  leaveDeductionMinor: 0n,
  unpaidLeaveDays: 0,
  overtimeMinor: 0n,
};

describe('buildBreakdown', () => {
  it('shows a recovery larger than the pay as carried to next month', () => {
    const b = buildBreakdown(
      line,
      parseLineDetail({
        deductions: [{ name: 'Advance', amountMinor: 2_500_000 }],
        uncappedNetMinor: -500_000,
      }),
    );
    expect(b.deductions).toEqual([
      { label: 'Advance', note: null, amountMinor: 2_500_000 },
      expect.objectContaining({
        label: 'Carried to next month',
        amountMinor: -500_000,
      }),
    ]);
    // What was actually taken off this month.
    expect(b.totalDeductionsMinor).toBe(2_000_000);
    expect(b.carriedForwardMinor).toBe(500_000);
  });

  it('adds no carry row when the pay covers the deductions', () => {
    const b = buildBreakdown(
      line,
      parseLineDetail({ deductions: [{ name: 'EOBI', amountMinor: 37_000 }] }),
    );
    expect(b.deductions.map((d) => d.label)).toEqual(['EOBI']);
    expect(b.totalDeductionsMinor).toBe(37_000);
    expect(b.carriedForwardMinor).toBe(0);
  });
});
