import { assertStructuresPayable } from './payroll-calculation.service';

const row = (name: string, basic: bigint, deduction: number) => ({
  staff: { name },
  structure: {
    basicMinor: basic,
    allowances: [{ name: 'House', amountMinor: 1000000 }],
    deductions: [{ name: 'Advance', amountMinor: deduction }],
  },
});

describe('legacy structures with deductions above gross', () => {
  it('stops calculation and names the staff', () => {
    expect(() =>
      assertStructuresPayable([
        row('Ayesha', 5000000n, 1000000),
        row('Bilal', 2000000n, 3500000),
      ]),
    ).toThrow(
      'Salary deductions are more than the gross salary for Bilal. Correct their salary structure, then calculate again.',
    );
  });

  it('accepts deductions up to gross', () => {
    expect(() =>
      assertStructuresPayable([row('Ayesha', 2000000n, 3000000)]),
    ).not.toThrow();
  });
});
