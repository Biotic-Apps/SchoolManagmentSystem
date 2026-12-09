import { billableForPeriod } from './enrollment-billing';

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe('billableForPeriod (audit F-07)', () => {
  it('bills an active enrollment from its start month', () => {
    const active = [
      { status: 'ACTIVE', startDate: d('2026-04-01'), endDate: null },
    ];
    expect(billableForPeriod(active, '2027-01')).toBe(true);
    expect(billableForPeriod(active, '2026-03')).toBe(false);
  });

  it('bills a leaver up to the month they left, not after', () => {
    const left = [
      {
        status: 'WITHDRAWN',
        startDate: d('2026-04-01'),
        endDate: d('2026-12-31'),
      },
    ];
    expect(billableForPeriod(left, '2026-12')).toBe(true);
    expect(billableForPeriod(left, '2027-01')).toBe(false);
    expect(billableForPeriod(left, '2027-02')).toBe(false);
  });

  it('refuses a student with no enrollment in the branch', () => {
    expect(billableForPeriod([], '2026-12')).toBe(false);
  });
});
