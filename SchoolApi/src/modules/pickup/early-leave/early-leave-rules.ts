import { formatDate } from '../../../core/common/dates';
import { conflict } from '../../../core/common/errors/errors';
import { hasPassed } from '../../school-day/school-schedule.service';

/** A request whose time has passed can still be rejected, never approved. */
export function assertLeaveNotPassed(
  leave: { date: Date; time: string },
  now = new Date(),
): void {
  if (hasPassed(formatDate(leave.date), leave.time, now))
    throw conflict('This early leave time has already passed');
}
