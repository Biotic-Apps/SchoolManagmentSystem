import { today } from './print-names';

describe('print-names today (audit #6)', () => {
  it('prints the school date, not the UTC date', () => {
    // 02:00 PKT on 08-Dec is still 07-Dec in UTC.
    expect(today(new Date('2026-12-07T21:00:00Z'))).toBe('2026-12-08');
  });
});
