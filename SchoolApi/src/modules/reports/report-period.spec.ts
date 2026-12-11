import { reportFileBaseName, reportPeriod } from './report-period';

describe('reportPeriod', () => {
  it('labels a month', () => {
    expect(reportPeriod({ branchId: 'b', month: '2026-11' })).toEqual({
      label: 'Nov 2026',
      slug: '2026-11',
    });
  });

  it('labels a date range', () => {
    expect(reportPeriod({ from: '2026-11-01', to: '2026-11-30' })).toEqual({
      label: '01-Nov-2026 to 30-Nov-2026',
      slug: '2026-11-01_2026-11-30',
    });
  });

  it('has no period for snapshot reports or bad params', () => {
    expect(reportPeriod({ branchId: 'b' })).toBeNull();
    expect(reportPeriod({ from: '2026-11-01' })).toBeNull();
    expect(reportPeriod({ month: 'November' })).toBeNull();
    expect(reportPeriod(null)).toBeNull();
  });
});

describe('reportFileBaseName', () => {
  it('names the file after the period, not the run date', () => {
    expect(
      reportFileBaseName(
        'attendance.monthly',
        { month: '2026-11' },
        '2026-12-10',
      ),
    ).toBe('attendance-monthly-2026-11');
    expect(
      reportFileBaseName(
        'fees.collection',
        { from: '2026-11-01', to: '2026-11-30' },
        '2026-12-10',
      ),
    ).toBe('fees-collection-2026-11-01_2026-11-30');
  });

  it('keeps the run date for "as of today" reports', () => {
    expect(
      reportFileBaseName('fees.aging', { branchId: 'b' }, '2026-12-10'),
    ).toBe('fees-aging-2026-12-10');
  });
});
