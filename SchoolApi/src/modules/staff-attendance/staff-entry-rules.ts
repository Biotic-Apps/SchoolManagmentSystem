import { formatDate } from '../../core/common/dates';
import { monthLabel } from '../fees/challans/challan-data';
import {
  forbidden,
  invalid,
  recordLocked,
} from '../../core/common/errors/errors';
import type { StaffEntryInputDto } from './dto/staff-attendance.dto';

const NO_TIMES = new Set(['ABSENT', 'LEAVE']);

export interface StaffRef {
  id: string;
  name: string;
  joinDate: Date;
}

/** The actor's own stored row for the day (null when nobody marked it yet). */
export interface StoredStaffRow {
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  remark: string | null;
}

export interface ActorRow {
  staffId: string;
  stored: StoredStaffRow | null;
}

const norm = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

/** True when the submitted entry repeats what is already stored. */
function unchanged(
  entry: StaffEntryInputDto,
  stored: StoredStaffRow | null,
): boolean {
  return (
    !!stored &&
    entry.status === stored.status &&
    norm(entry.checkIn) === norm(stored.checkIn) &&
    norm(entry.checkOut) === norm(stored.checkOut) &&
    norm(entry.remark) === norm(stored.remark)
  );
}

/**
 * Row checks of a staff register save (feeds payroll, backendFlows §7.2):
 * nobody marks their own row (no self-approval), no days before the staff
 * member joined, no times on ABSENT / LEAVE, check-out not before check-in.
 *
 * The register sends every marked row, including the actor's own row that
 * someone else marked. An unchanged own row is dropped (not re-saved, so its
 * marker stays); only an attempt to create or change it is refused.
 * Returns the entries to save.
 */
export function assertStaffEntries(
  entries: StaffEntryInputDto[],
  staff: Map<string, StaffRef>,
  date: Date,
  actor: ActorRow | null,
): StaffEntryInputDto[] {
  const toSave: StaffEntryInputDto[] = [];
  for (const entry of entries) {
    const person = staff.get(entry.staffId);
    if (!person) throw invalid('Staff must belong to this branch');
    if (actor && entry.staffId === actor.staffId) {
      if (unchanged(entry, actor.stored)) continue;
      throw forbidden('You cannot mark your own attendance');
    }
    if (date < person.joinDate)
      throw invalid(
        `${person.name} joined on ${formatDate(person.joinDate)}; attendance cannot be marked before that`,
      );
    if (NO_TIMES.has(entry.status) && (entry.checkIn || entry.checkOut))
      throw invalid(
        `${person.name}: check-in / check-out times are only for staff who were at school`,
      );
    // Audit B3: a check-out needs the check-in it closes.
    if (norm(entry.checkOut) && !norm(entry.checkIn))
      throw invalid(`${person.name}: check-out needs a check-in time`);
    if (entry.checkIn && entry.checkOut && entry.checkOut < entry.checkIn)
      throw invalid(`${person.name}: check-out cannot be before check-in`);
    toSave.push(entry);
  }
  return toSave;
}

/** Unmarked days stop at today: future working days are not "unmarked". */
export function capAtToday(to: Date, today: Date): Date {
  return to > today ? today : to;
}

/**
 * Payroll statuses after which the month's staff attendance is frozen: the
 * run has been approved (or paid/closed) on the attendance it was calculated
 * from, so a later change would silently disagree with what staff were paid.
 * DRAFT / CALCULATED / REVIEWED runs can still be recalculated.
 */
export const LOCKING_PAYROLL_STATUSES = new Set([
  'APPROVED',
  'PARTIALLY_PAID',
  'PAID',
  'CLOSED',
]);

/**
 * Why the day's staff attendance can no longer change (a finalised payroll
 * run for the branch and month), or null while it is open. The register shows
 * it up front; saving refuses with the same words.
 */
export function payrollLockReason(
  date: Date,
  run: { status: string } | null,
  what = 'staff attendance of that month can no longer be changed',
): string | null {
  if (!run || !LOCKING_PAYROLL_STATUSES.has(run.status)) return null;
  const month = monthLabel(formatDate(date).slice(0, 7));
  const status = run.status.toLowerCase().replace('_', ' ');
  return `Payroll for ${month} is ${status}, so ${what}.`;
}

/** 423 when the day's month has a finalised payroll run for the branch. */
export function assertPayrollOpen(
  date: Date,
  run: { status: string } | null,
  what?: string,
): void {
  const reason = payrollLockReason(date, run, what);
  if (reason) throw recordLocked(reason);
}
