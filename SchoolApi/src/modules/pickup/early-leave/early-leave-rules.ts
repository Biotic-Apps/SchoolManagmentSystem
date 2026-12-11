import { formatDate } from '../../../core/common/dates';
import { conflict } from '../../../core/common/errors/errors';
import type { Scope } from '../../../core/rbac/scope/scope';
import { hasPassed } from '../../school-day/school-schedule.service';

/** A request whose time has passed can still be rejected, never approved. */
export function assertLeaveNotPassed(
  leave: { date: Date; time: string },
  now = new Date(),
): void {
  if (hasPassed(formatDate(leave.date), leave.time, now))
    throw conflict('This early leave time has already passed');
}

/**
 * Owner decision 2026-12-11: the class teacher of the request's section
 * (a SECTION assignment, never a subject-only one) or a manager of its
 * branch/school (office, principal) decides an early leave. The caller must
 * also hold pickup.approve (controller).
 */
export function canDecideEarlyLeave(
  scope: Scope,
  leave: { sectionId: string; branchId: string; schoolId: string },
): boolean {
  return (
    scope.classSectionIds.has(leave.sectionId) ||
    scope.canManageBranch({ id: leave.branchId, schoolId: leave.schoolId })
  );
}
