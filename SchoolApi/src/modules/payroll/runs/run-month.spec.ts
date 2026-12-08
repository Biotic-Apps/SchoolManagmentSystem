import { assertRunMonthEnded, assertRunMonthStarted } from './run-month';

describe('payroll run month rules', () => {
  it('refuses runs for a month that has not started', () => {
    expect(() => assertRunMonthStarted('2027-01', '2026-12-08')).toThrow(
      'Payroll for January 2027 cannot be created before the month starts',
    );
    expect(() => assertRunMonthStarted('2026-12', '2026-12-08')).not.toThrow();
    expect(() => assertRunMonthStarted('2026-11', '2026-12-08')).not.toThrow();
  });

  it('allows approval and closing only from the last day of the month', () => {
    expect(() =>
      assertRunMonthEnded('2026-12', 'approved', '2026-12-08'),
    ).toThrow(
      'Payroll for December 2026 can be approved from 31 December 2026',
    );
    expect(() =>
      assertRunMonthEnded('2026-12', 'closed', '2026-12-31'),
    ).not.toThrow();
    expect(() =>
      assertRunMonthEnded('2026-11', 'closed', '2026-12-08'),
    ).not.toThrow();
    expect(() =>
      assertRunMonthEnded('2027-02', 'approved', '2027-02-28'),
    ).not.toThrow();
  });
});
