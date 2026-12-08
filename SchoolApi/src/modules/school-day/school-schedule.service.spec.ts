import { parseDate } from '../../core/common/dates';
import { ErrorCode } from '../../core/common/errors/error-code.enum';
import type { PrismaService } from '../../core/prisma/prisma.service';
import {
  assertScheduleTimes,
  hasPassed,
  SchoolScheduleService,
  type ScheduleRequest,
} from './school-schedule.service';
import type { WorkingDayService } from './working-day.service';

// Tuesday 2026-12-08, 13:30 in Karachi (UTC+5).
const NOW = new Date('2026-12-08T08:30:00.000Z');
const TIMINGS = {
  opensAt: '08:00',
  closesAt: '14:00',
  attendanceLockAt: '10:00',
  staffArrivesAt: '07:30',
  staffLeavesAt: '15:00',
};
const leave = (date: string, startTime: string): ScheduleRequest => ({
  branchId: 'b',
  date,
  startTime,
  hours: 'students',
  label: 'Early leave',
});
const slot = (date: string, startTime: string, endTime: string) => ({
  ...leave(date, startTime),
  endTime,
  hours: 'staff' as const,
  label: 'Slot',
});

describe('assertScheduleTimes', () => {
  const check = (req: ScheduleRequest) => () =>
    assertScheduleTimes(req, TIMINGS, NOW);

  it('accepts a later time today and a day within 90 days', () => {
    expect(check(leave('2026-12-08', '13:45'))).not.toThrow();
    expect(check(leave('2027-03-08', '10:00'))).not.toThrow();
    expect(check(slot('2026-12-09', '14:30', '15:30'))).not.toThrow();
  });

  it('rejects a time already passed today', () => {
    expect(check(leave('2026-12-08', '11:30'))).toThrow(
      'Early leave time has already passed',
    );
  });

  it('rejects a past day and one more than 90 days ahead', () => {
    expect(check(leave('2026-12-07', '11:30'))).toThrow('in the past');
    expect(check(leave('2027-03-09', '10:00'))).toThrow('at most 90 days');
    expect(check(leave('2031-06-02', '10:00'))).toThrow('at most 90 days');
  });

  it('keeps early leave inside student hours', () => {
    expect(check(leave('2026-12-09', '23:00'))).toThrow(
      'within school hours (08:00–14:00)',
    );
    expect(check(leave('2026-12-09', '07:00'))).toThrow('within school hours');
    expect(check(leave('2026-12-09', '14:00'))).toThrow('within school hours');
  });

  it('lets meetings run up to an hour after staff leave, not at night', () => {
    expect(check(slot('2026-12-09', '15:30', '16:00'))).not.toThrow();
    expect(check(slot('2026-12-09', '15:45', '16:15'))).toThrow(
      'within school hours (07:30–16:00)',
    );
    expect(check(slot('2026-12-09', '22:00', '22:30'))).toThrow(
      'within school hours',
    );
  });

  it('falls back to default hours without branch timings', () => {
    expect(() =>
      assertScheduleTimes(leave('2026-12-09', '18:00'), null, NOW),
    ).toThrow('within school hours (07:00–17:00)');
  });
});

describe('hasPassed', () => {
  it('compares in school time', () => {
    expect(hasPassed('2026-12-08', '13:30', NOW)).toBe(true);
    expect(hasPassed('2026-12-08', '13:31', NOW)).toBe(false);
  });
});

describe('SchoolScheduleService', () => {
  function setup(opts: { sessions?: object[]; workingDay?: boolean } = {}) {
    const prisma = {
      branch: { findUnique: jest.fn().mockResolvedValue({ timings: TIMINGS }) },
      academicSession: {
        findMany: jest.fn().mockResolvedValue(
          opts.sessions ?? [
            {
              startDate: parseDate('2026-08-01'),
              endDate: parseDate('2027-06-30'),
            },
          ],
        ),
      },
      student: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ admissionDate: parseDate('2026-11-27') }),
      },
    };
    const workingDays = {
      assertWorkingDay: jest.fn(() =>
        opts.workingDay === false
          ? Promise.reject(new Error('not a working day'))
          : Promise.resolve(),
      ),
    };
    const service = new SchoolScheduleService(
      prisma as unknown as PrismaService,
      workingDays as unknown as WorkingDayService,
    );
    return { service, prisma, workingDays };
  }

  it('checks the working day (weekly days and calendar holidays)', async () => {
    const { service, workingDays } = setup({ workingDay: false });
    await expect(
      service.assertSchedulable(leave('2026-12-13', '11:30'), NOW),
    ).rejects.toThrow('not a working day');
    expect(workingDays.assertWorkingDay).toHaveBeenCalledWith(
      'b',
      parseDate('2026-12-13'),
    );
  });

  it('rejects a day outside the academic session', async () => {
    const { service } = setup({
      sessions: [
        {
          startDate: parseDate('2026-08-01'),
          endDate: parseDate('2026-12-31'),
        },
      ],
    });
    await expect(
      service.assertSchedulable(leave('2027-01-04', '10:00'), NOW),
    ).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      message: '2027-01-04 is outside the academic session',
    });
  });

  it('accepts an open school day within hours', async () => {
    const { service } = setup();
    await expect(
      service.assertSchedulable(leave('2026-12-09', '11:30'), NOW),
    ).resolves.toBeUndefined();
  });

  describe('assertRecentPast', () => {
    const past = (at: string, workingDay = false) => ({
      studentId: 's1',
      branchId: 'b',
      at: new Date(at),
      label: 'Departure',
      maxDaysBack: 7,
      workingDay,
    });

    it('rejects a time before the admission or older than the window', async () => {
      const { service } = setup();
      await expect(
        service.assertRecentPast(past('2025-01-06T05:00:00Z'), NOW),
      ).rejects.toThrow('at most 7 days in the past');
      await expect(
        service.assertRecentPast(
          { ...past('2026-11-26T05:00:00Z'), maxDaysBack: 30 },
          NOW,
        ),
      ).rejects.toThrow("before the student's admission");
    });

    it('checks the working day when asked', async () => {
      const { service, workingDays } = setup({ workingDay: false });
      await expect(
        service.assertRecentPast(past('2026-12-06T05:00:00Z', true), NOW),
      ).rejects.toThrow('not a working day');
      expect(workingDays.assertWorkingDay).toHaveBeenCalledWith(
        'b',
        parseDate('2026-12-06'),
      );
    });

    it('accepts a recent school day', async () => {
      const { service } = setup();
      await expect(
        service.assertRecentPast(past('2026-12-07T06:00:00Z', true), NOW),
      ).resolves.toBeUndefined();
    });
  });
});
