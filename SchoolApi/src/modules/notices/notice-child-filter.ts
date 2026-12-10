import type { Prisma } from '../../generated/prisma/client';

/** Where a child sits today: what decides which notices concern them. */
export interface NoticeChild {
  schoolId: string;
  branchId: string;
  classId: string;
  sectionId: string;
}

type Db = Pick<Prisma.TransactionClient, 'enrollment' | 'guardian'>;

/** Guardian records of a parent's login (targets of guardian-addressed notices). */
export async function guardianIdsOf(db: Db, userId: string): Promise<string[]> {
  const rows = await db.guardian.findMany({
    where: { userId },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/** The child's active placement, or null when not enrolled. */
export async function findNoticeChild(
  db: Db,
  studentId: string,
): Promise<NoticeChild | null> {
  const row = await db.enrollment.findFirst({
    where: { studentId, status: 'ACTIVE' },
    select: {
      schoolId: true,
      branchId: true,
      sectionId: true,
      section: { select: { classId: true } },
    },
  });
  if (!row) return null;
  return {
    schoolId: row.schoolId,
    branchId: row.branchId,
    classId: row.section.classId,
    sectionId: row.sectionId,
  };
}

/**
 * Parent view of one child (the Topbar child switcher): notices of the
 * child's school that are school-wide or target the child's branch, class or
 * section, plus notices addressed to guardians by name (those are personal
 * to the parent). Another child's class notices stay out.
 */
export function childNoticeWhere(
  child: NoticeChild,
  guardianIds: string[] = [],
): Prisma.NoticeWhereInput {
  return {
    schoolId: child.schoolId,
    OR: [
      { audience: { path: ['schoolWide'], equals: true } },
      { audience: { path: ['branchIds'], array_contains: [child.branchId] } },
      { audience: { path: ['classIds'], array_contains: [child.classId] } },
      { audience: { path: ['sectionIds'], array_contains: [child.sectionId] } },
      ...guardianIds.map((id) => ({
        audience: { path: ['guardianIds'], array_contains: [id] },
      })),
    ],
  };
}

/** `childNoticeWhere` for a parent's login and child; null when the child is not enrolled. */
export async function childNoticeFilter(
  db: Db,
  userId: string,
  studentId: string,
): Promise<Prisma.NoticeWhereInput | null> {
  const [child, guardianIds] = await Promise.all([
    findNoticeChild(db, studentId),
    guardianIdsOf(db, userId),
  ]);
  return child ? childNoticeWhere(child, guardianIds) : null;
}
