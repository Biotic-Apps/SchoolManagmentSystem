import { Injectable } from '@nestjs/common';
import { formatDate, parseDate } from '../../core/common/dates';
import { invalid, notFound } from '../../core/common/errors/errors';
import { schoolDate, schoolDateTime } from '../../core/common/school-time';
import { assertNotPastDay } from '../../core/common/time-checks';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { BranchTimingsDto } from '../branches/dto/branch.dto';
import { withStaffDefaults } from '../branches/timings/branch-timings';
import { WorkingDayService } from './working-day.service';

const DAY_MS = 86_400_000;

/** How far ahead families and staff may plan an early leave or meeting. */
export const MAX_SCHEDULE_DAYS_AHEAD = 90;
/** Meetings may run this long after staff leave (parents often come after school). */
export const MEETING_GRACE_MINUTES = 60;
/** Hours used when a branch has no timings configured. */
export const DEFAULT_HOURS = { from: '07:00', to: '17:00' } as const;

export interface ScheduleRequest {
  branchId: string;
  /** `YYYY-MM-DD` (school date). */
  date: string;
  /** `HH:mm` start (or the single time of an early leave). */
  startTime: string;
  /** `HH:mm` end, when the entry spans time. */
  endTime?: string;
  /** Session the entry belongs to; else any active session of the branch. */
  sessionId?: string;
  /** `students`: opensAt–closesAt; `staff`: staff hours plus the meeting grace. */
  hours: 'students' | 'staff';
  /** Used in messages: "Early leave", "Slot", "Meeting". */
  label: string;
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHhMm = (minutes: number): string => {
  const total = Math.min(minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** The `[from, to]` wall-clock window entries of this kind must fit in. */
export function scheduleHours(
  timings: BranchTimingsDto | null,
  hours: 'students' | 'staff',
): { from: string; to: string } {
  if (!timings) return { ...DEFAULT_HOURS };
  if (hours === 'students')
    return { from: timings.opensAt, to: timings.closesAt };
  return {
    from: timings.staffArrivesAt,
    to: toHhMm(toMinutes(timings.staffLeavesAt) + MEETING_GRACE_MINUTES),
  };
}

/** Whether `date` `time` (school wall clock) is already past. */
export function hasPassed(
  date: string,
  time: string,
  now = new Date(),
): boolean {
  return schoolDateTime(date, time).getTime() <= now.getTime();
}

/** Checks that need no database: date window, start not passed, inside hours. */
export function assertScheduleTimes(
  req: ScheduleRequest,
  timings: BranchTimingsDto | null,
  now = new Date(),
): void {
  assertNotPastDay(req.date, `${req.label} date`, now);
  const last = formatDate(
    new Date(
      parseDate(schoolDate(now)).getTime() + MAX_SCHEDULE_DAYS_AHEAD * DAY_MS,
    ),
  );
  if (req.date > last)
    throw invalid(
      `${req.label} date can be at most ${MAX_SCHEDULE_DAYS_AHEAD} days ahead`,
      { date: req.date },
    );
  if (hasPassed(req.date, req.startTime, now))
    throw invalid(`${req.label} time has already passed`, {
      date: req.date,
      time: req.startTime,
    });
  const { from, to } = scheduleHours(timings, req.hours);
  const end = req.endTime ?? req.startTime;
  const fits =
    req.startTime >= from && (req.endTime ? end <= to : req.startTime < to);
  if (!fits)
    throw invalid(`${req.label} must be within school hours (${from}–${to})`, {
      reason: 'OUTSIDE_SCHOOL_HOURS',
      from,
      to,
    });
}

/**
 * Rules for things families and staff plan on a school day (early leave,
 * meeting slots, meetings): a working day of the branch (weekly days minus
 * calendar holidays/vacations) inside the academic session, from now up to
 * {@link MAX_SCHEDULE_DAYS_AHEAD} days ahead and within the branch's hours.
 */
@Injectable()
export class SchoolScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workingDays: WorkingDayService,
  ) {}

  async assertSchedulable(
    req: ScheduleRequest,
    now = new Date(),
  ): Promise<void> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: req.branchId },
      select: { timings: true },
    });
    if (!branch) throw notFound('Branch');
    const timings = branch.timings
      ? withStaffDefaults(branch.timings as unknown as BranchTimingsDto)
      : null;
    assertScheduleTimes(req, timings, now);
    const day = parseDate(req.date);
    await this.assertInSession(req, day);
    await this.workingDays.assertWorkingDay(req.branchId, day);
  }

  /**
   * A record about something that already happened (departure, incident):
   * not before the child's admission and at most `maxDaysBack` school days
   * ago; with `workingDay`, also on a working day of the branch.
   */
  async assertRecentPast(
    opts: {
      studentId: string;
      branchId: string;
      at: Date;
      label: string;
      maxDaysBack: number;
      workingDay?: boolean;
    },
    now = new Date(),
  ): Promise<void> {
    const day = schoolDate(opts.at);
    const earliest = formatDate(
      new Date(
        parseDate(schoolDate(now)).getTime() - opts.maxDaysBack * DAY_MS,
      ),
    );
    if (day < earliest)
      throw invalid(
        `${opts.label} can be at most ${opts.maxDaysBack} days in the past`,
      );
    const student = await this.prisma.student.findUnique({
      where: { id: opts.studentId },
      select: { admissionDate: true },
    });
    if (student && day < formatDate(student.admissionDate))
      throw invalid(`${opts.label} cannot be before the student's admission`);
    if (opts.workingDay)
      await this.workingDays.assertWorkingDay(opts.branchId, parseDate(day));
  }

  private async assertInSession(
    req: ScheduleRequest,
    day: Date,
  ): Promise<void> {
    const sessions = await this.prisma.academicSession.findMany({
      where: req.sessionId
        ? { id: req.sessionId }
        : { branchId: req.branchId, status: 'ACTIVE' },
      select: { startDate: true, endDate: true },
    });
    // A branch without any active session yet has nothing to check against.
    if (sessions.length === 0) return;
    if (!sessions.some((s) => s.startDate <= day && s.endDate >= day))
      throw invalid(`${req.date} is outside the academic session`, {
        reason: 'OUTSIDE_SESSION',
      });
  }
}
