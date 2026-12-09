import { parseDate } from '../../core/common/dates';
import {
  assertLeaveWindow,
  daysToFill,
  LEAVE_BACKDATE_DAYS,
  monthsBetween,
} from './leave-rules';

const d = parseDate;
const today = d('2026-12-09');
const session = {
  name: '2026-27',
  startDate: d('2026-04-01'),
  endDate: d('2027-03-31'),
};

describe('assertLeaveWindow (audit #9 / B4)', () => {
  it('accepts leave inside the session and the back-dating window', () => {
    expect(() =>
      assertLeaveWindow(d('2026-11-15'), d('2026-11-16'), today, session),
    ).not.toThrow();
    expect(() =>
      assertLeaveWindow(d('2026-12-20'), d('2026-12-22'), today, session),
    ).not.toThrow();
  });

  it(`refuses leave starting more than ${LEAVE_BACKDATE_DAYS} days back`, () => {
    expect(() =>
      assertLeaveWindow(d('2026-11-08'), d('2026-11-10'), today, session),
    ).toThrow('at most 30 days back');
  });

  it('refuses leave outside the active session', () => {
    expect(() =>
      assertLeaveWindow(d('2031-01-01'), d('2031-01-02'), today, session),
    ).toThrow('within the academic session');
    expect(() =>
      assertLeaveWindow(d('2027-03-30'), d('2027-04-02'), today, session),
    ).toThrow('within the academic session');
  });

  it('only applies the back-dating limit without an active session', () => {
    expect(() =>
      assertLeaveWindow(d('2027-06-01'), d('2027-06-02'), today, null),
    ).not.toThrow();
  });
});

describe('monthsBetween', () => {
  it('lists every month touched, including the middle ones', () => {
    expect(monthsBetween(d('2026-11-30'), d('2027-01-02'))).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
  });
});

describe('daysToFill (audit #9)', () => {
  it('keeps days on which the person checked in', () => {
    const days = [d('2026-12-01'), d('2026-12-02'), d('2026-12-03')];
    const existing = [
      { date: d('2026-12-01'), checkIn: '07:40' },
      { date: d('2026-12-02'), checkIn: null },
    ];
    expect(daysToFill(days, existing)).toEqual([
      d('2026-12-02'),
      d('2026-12-03'),
    ]);
  });
});
