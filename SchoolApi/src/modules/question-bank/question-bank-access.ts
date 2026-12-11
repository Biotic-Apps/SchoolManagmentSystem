import type { Scope } from '../../core/rbac/scope/scope';

/**
 * The question bank and generated papers belong to a school, not a branch:
 * any staff member working in the school (principal, coordinator, teacher —
 * whose scope is a branch or a section) may add to it; the route permission
 * (questions.add, …) decides who. Other schools stay out of reach, and
 * guardians never write.
 */
export function canWriteSchoolBank(scope: Scope, schoolId: string): boolean {
  return !scope.guardian && scope.canReadSchool(schoolId);
}

/**
 * Editing an existing question/paper: school managers and branch leaders may
 * edit anything in their school; section-limited staff (teachers) only what
 * they created themselves.
 */
export function canEditBankItem(
  scope: Scope,
  userId: string,
  item: { schoolId: string; createdById: string },
): boolean {
  if (scope.canManageSchool(item.schoolId)) return true;
  if (!canWriteSchoolBank(scope, item.schoolId)) return false;
  return !scope.sectionLimited || item.createdById === userId;
}

/**
 * Teachers (section-limited) add questions only for a subject they teach in
 * some section (audit L8); principals and coordinators add for any subject.
 */
export function canWriteSubject(scope: Scope, subjectId: string): boolean {
  if (!scope.sectionLimited) return true;
  for (const key of scope.subjectSectionKeys)
    if (key.endsWith(`:${subjectId}`)) return true;
  return false;
}
