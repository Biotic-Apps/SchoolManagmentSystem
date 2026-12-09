import { formatDate } from '../../core/common/dates';
import { invalid } from '../../core/common/errors/errors';

const DAY_MS = 86_400_000;

/**
 * How far back leave may be requested (audit #9 / B4): a forgotten sick day
 * can still be filed, but not a month-old range that would rewrite attendance
 * after payroll was worked out on it.
 */
export const LEAVE_BACKDATE_DAYS = 30;

/** The dated range a request must stay inside: the branch's active session. */
export interface SessionRange {
  name: string;
  startDate: Date;
  endDate: Date;
}

/**
 * Leave dates must lie inside the active session and not start more than
 * LEAVE_BACKDATE_DAYS before today (audit B4: 2031 and month-old ranges were
 * accepted). A branch with no active session only gets the back-dating limit.
 */
export function assertLeaveWindow(
  from: Date,
  to: Date,
  today: Date,
  session: SessionRange | null,
): void {
  const earliest = new Date(today.getTime() - LEAVE_BACKDATE_DAYS * DAY_MS);
  if (from < earliest)
    throw invalid(
      `Leave can be requested at most ${LEAVE_BACKDATE_DAYS} days back (from ${formatDate(earliest)})`,
      { reason: 'LEAVE_TOO_OLD' },
    );
  if (session && (from < session.startDate || to > session.endDate))
    throw invalid(
      `Leave must be within the academic session ${session.name} (${formatDate(session.startDate)} to ${formatDate(session.endDate)})`,
      { reason: 'OUTSIDE_SESSION' },
    );
}

/** The distinct `YYYY-MM` months of the given days, in order. */
export function monthsOf(days: Date[]): string[] {
  return [...new Set(days.map((d) => formatDate(d).slice(0, 7)))];
}

/** Every `YYYY-MM` month touched by `[from, to]`. */
export function monthsBetween(from: Date, to: Date): string[] {
  const days: Date[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS)
    days.push(new Date(t));
  return monthsOf(days);
}

/**
 * Days approved leave may write as LEAVE (audit #9): a day the person
 * actually checked in on keeps its record — the leave does not erase that
 * they came to school.
 */
export function daysToFill(
  days: Date[],
  existing: { date: Date; checkIn: string | null }[],
): Date[] {
  const checkedIn = new Set(
    existing.filter((r) => r.checkIn).map((r) => formatDate(r.date)),
  );
  return days.filter((d) => !checkedIn.has(formatDate(d)));
}
