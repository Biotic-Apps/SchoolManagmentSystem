import { firstUpcoming } from './payroll-staff.service';

describe('firstUpcoming', () => {
  it('finds the earliest salary that starts after this month', () => {
    const rows = [
      { effectiveFrom: '2027-03' },
      { effectiveFrom: '2027-01' },
      { effectiveFrom: '2026-10' },
    ];
    expect(firstUpcoming(rows, '2026-12')).toBe('2027-01');
  });

  it('is null when nothing is dated ahead', () => {
    expect(firstUpcoming([{ effectiveFrom: '2026-12' }], '2026-12')).toBeNull();
    expect(firstUpcoming([], '2026-12')).toBeNull();
  });
});
