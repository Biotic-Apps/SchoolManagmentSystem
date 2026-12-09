import { concessionMonths } from './concessions.service';

describe('concessionMonths (audit F-15)', () => {
  it('counts every month the concession covers', () => {
    expect(concessionMonths('2026-04', '2026-04')).toBe(1);
    expect(concessionMonths('2026-04', '2027-03')).toBe(12);
  });

  it('is at least one month', () => {
    expect(concessionMonths('2026-05', '2026-04')).toBe(1);
  });
});
