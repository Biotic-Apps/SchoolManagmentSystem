import { parseDate } from '../../core/common/dates';
import {
  assertPayrollOpen,
  assertStaffEntries,
  capAtToday,
  payrollLockReason,
  type StaffRef,
} from './staff-entry-rules';

const staff = new Map<string, StaffRef>([
  ['t1', { id: 't1', name: 'Bilal', joinDate: parseDate('2026-04-01') }],
  ['co', { id: 'co', name: 'Coordinator', joinDate: parseDate('2026-04-01') }],
]);
const day = parseDate('2026-11-26');

describe('assertStaffEntries', () => {
  it('accepts a normal day', () => {
    expect(() =>
      assertStaffEntries(
        [
          {
            staffId: 't1',
            status: 'PRESENT',
            checkIn: '07:30',
            checkOut: '13:30',
          },
        ],
        staff,
        day,
        { staffId: 'co', stored: null },
      ),
    ).not.toThrow();
  });

  it('refuses a check-out without a check-in (audit B3)', () => {
    expect(() =>
      assertStaffEntries(
        [{ staffId: 't1', status: 'PRESENT', checkOut: '13:30' }],
        staff,
        day,
        null,
      ),
    ).toThrow('check-out needs a check-in');
  });

  it('blocks marking your own row (self-approval of payroll input)', () => {
    expect(() =>
      assertStaffEntries([{ staffId: 'co', status: 'PRESENT' }], staff, day, {
        staffId: 'co',
        stored: null,
      }),
    ).toThrow('your own attendance');
  });

  it('skips the actor own row when it is unchanged and saves the rest (C8 side effect)', () => {
    const stored = {
      status: 'PRESENT',
      checkIn: '07:30',
      checkOut: null,
      remark: null,
    };
    const saved = assertStaffEntries(
      [
        { staffId: 'co', status: 'PRESENT', checkIn: '07:30' },
        { staffId: 't1', status: 'LATE', checkIn: '08:10' },
      ],
      staff,
      day,
      { staffId: 'co', stored },
    );
    expect(saved.map((e) => e.staffId)).toEqual(['t1']);
  });

  it('still refuses changing the actor own marked row', () => {
    expect(() =>
      assertStaffEntries(
        [
          { staffId: 'co', status: 'ABSENT' },
          { staffId: 't1', status: 'PRESENT' },
        ],
        staff,
        day,
        {
          staffId: 'co',
          stored: {
            status: 'PRESENT',
            checkIn: null,
            checkOut: null,
            remark: null,
          },
        },
      ),
    ).toThrow('your own attendance');
    expect(() =>
      assertStaffEntries(
        [{ staffId: 'co', status: 'PRESENT', checkIn: '07:00' }],
        staff,
        day,
        {
          staffId: 'co',
          stored: {
            status: 'PRESENT',
            checkIn: '07:30',
            checkOut: null,
            remark: null,
          },
        },
      ),
    ).toThrow('your own attendance');
  });

  it('returns every entry when the actor has no staff row', () => {
    const saved = assertStaffEntries(
      [{ staffId: 't1', status: 'PRESENT' }],
      staff,
      day,
      null,
    );
    expect(saved).toHaveLength(1);
  });

  it('rejects check-out before check-in and times on an absent day', () => {
    expect(() =>
      assertStaffEntries(
        [
          {
            staffId: 't1',
            status: 'PRESENT',
            checkIn: '14:00',
            checkOut: '08:00',
          },
        ],
        staff,
        day,
        null,
      ),
    ).toThrow('check-out cannot be before check-in');
    expect(() =>
      assertStaffEntries(
        [{ staffId: 't1', status: 'ABSENT', checkIn: '07:45' }],
        staff,
        day,
        null,
      ),
    ).toThrow('only for staff who were at school');
  });

  it('rejects days before the staff member joined and unknown staff', () => {
    expect(() =>
      assertStaffEntries(
        [{ staffId: 't1', status: 'PRESENT' }],
        staff,
        parseDate('2025-01-06'),
        null,
      ),
    ).toThrow('joined on 2026-04-01');
    expect(() =>
      assertStaffEntries(
        [{ staffId: 'x', status: 'PRESENT' }],
        staff,
        day,
        null,
      ),
    ).toThrow('belong to this branch');
  });
});

describe('capAtToday', () => {
  it('stops the unmarked count at today', () => {
    const today = parseDate('2026-11-27');
    expect(capAtToday(parseDate('2026-12-31'), today)).toEqual(today);
    expect(capAtToday(parseDate('2026-11-20'), today)).toEqual(
      parseDate('2026-11-20'),
    );
  });
});

describe('assertPayrollOpen', () => {
  const day = parseDate('2026-11-16');

  it('allows days with no payroll run or a run still being worked on', () => {
    expect(() => assertPayrollOpen(day, null)).not.toThrow();
    for (const status of ['DRAFT', 'CALCULATED', 'REVIEWED']) {
      expect(() => assertPayrollOpen(day, { status })).not.toThrow();
    }
  });

  it('locks a month whose payroll is approved, paid or closed (423)', () => {
    for (const status of ['APPROVED', 'PARTIALLY_PAID', 'PAID', 'CLOSED']) {
      expect(() => assertPayrollOpen(day, { status })).toThrow(
        /Payroll for Nov 2026 is .*can no longer be changed/,
      );
    }
    try {
      assertPayrollOpen(day, { status: 'CLOSED' });
    } catch (e) {
      expect(e).toMatchObject({ status: 423 });
    }
  });
});

describe('payrollLockReason', () => {
  const day = parseDate('2026-12-10');

  it('names the month in words for the up-front notice', () => {
    expect(payrollLockReason(day, { status: 'PARTIALLY_PAID' })).toBe(
      'Payroll for Dec 2026 is partially paid, so staff attendance of that month can no longer be changed.',
    );
  });

  it('is null while the month is open', () => {
    expect(payrollLockReason(day, null)).toBeNull();
    expect(payrollLockReason(day, { status: 'CALCULATED' })).toBeNull();
  });
});
