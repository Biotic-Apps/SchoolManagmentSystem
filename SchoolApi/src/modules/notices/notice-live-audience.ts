import type { Prisma } from '../../generated/prisma/client';
import { today } from '../../core/common/week';
import { RoleKey } from '../../core/rbac/role-key.enum';

/**
 * Late joiners (owner decision 2026-12-11): recipients are frozen when a
 * notice is published, so someone who joins its audience later (new
 * admission, section change, new guardian link, new staff) would never see
 * it. They do see it while it is still *active*: published and not withdrawn
 * (withdrawing sets EXPIRED), and not past its expiry date. A notice without
 * an expiry date counts as active for this many days after publishing, so a
 * new parent's board is not flooded with last year's notices.
 */
export const LATE_JOIN_DAYS = 30;

const DAY_MS = 86_400_000;

type Db = Pick<
  Prisma.TransactionClient,
  'roleAssignment' | 'section' | 'studentGuardian' | 'guardian'
>;

type Where = Prisma.NoticeWhereInput;

/** Published, not withdrawn and not expired (no expiry: published within `LATE_JOIN_DAYS`). */
export function activeNoticeWhere(day = today(), now = new Date()): Where {
  return {
    status: 'PUBLISHED',
    OR: [
      { expiresOn: { gte: day } },
      {
        expiresOn: null,
        publishedAt: { gte: new Date(now.getTime() - LATE_JOIN_DAYS * DAY_MS) },
      },
    ],
  };
}

/** Where a section sits (a teacher's section or a child's placement). */
interface Place {
  schoolId: string;
  branchId: string;
  classId: string;
  sectionId: string;
}

const has = (key: string, id: string): Where => ({
  audience: { path: [key], array_contains: [id] },
});

const schoolWide = (schoolId: string): Where => ({
  schoolId,
  audience: { path: ['schoolWide'], equals: true },
});

/**
 * Class targets expand to the class's sections in the notice's branch only
 * (see `NoticeRecipientsService.sectionIds`).
 */
const classOf = (place: Place): Where => ({
  AND: [
    has('classIds', place.classId),
    { OR: [{ branchId: null }, { branchId: place.branchId }] },
  ],
});

/**
 * Notices whose audience includes the user *now*, resolved through the same
 * rules as publishing (`NoticeRecipientsService.resolve`), limited to active
 * notices. Null when the user belongs to no audience at all.
 *
 * - staff (any non-parent role): school-wide notices of their school, notices
 *   to their branch; teachers also notices to their sections and classes.
 *   These include staff-only notices.
 * - guardians (verified link, active child enrolled): notices to the child's
 *   school, branch, class or section, and notices addressed to them by name;
 *   never staff-only ones.
 *
 * Bounded: a handful of indexed lookups on the user's own links, and one OR
 * clause per school / branch / section / child they belong to.
 */
export async function liveNoticeWhere(
  db: Db,
  userId: string,
  day = today(),
): Promise<Where | null> {
  const now = new Date();
  const [assignments, teaching, children, guardians] = await Promise.all([
    db.roleAssignment.findMany({
      where: {
        userId,
        revokedAt: null,
        validFrom: { lte: now },
        OR: [{ validUntil: null }, { validUntil: { gt: now } }],
      },
      select: {
        schoolId: true,
        branchId: true,
        role: { select: { key: true } },
      },
    }),
    db.section.findMany({
      where: {
        OR: [
          { classTeacher: { userId } },
          {
            staffAssignments: {
              some: {
                staff: { userId },
                kind: { in: ['CLASS_TEACHER', 'SUBJECT_TEACHER'] },
                endedAt: null,
              },
            },
          },
        ],
      },
      select: {
        id: true,
        schoolId: true,
        branchId: true,
        classId: true,
        status: true,
      },
    }),
    db.studentGuardian.findMany({
      where: {
        status: 'VERIFIED',
        guardian: { userId },
        student: { status: 'ACTIVE' },
      },
      select: {
        student: {
          select: {
            enrollments: {
              where: { status: 'ACTIVE' },
              select: {
                schoolId: true,
                branchId: true,
                sectionId: true,
                section: { select: { classId: true } },
              },
            },
          },
        },
      },
    }),
    db.guardian.findMany({
      where: { userId },
      select: { id: true, schoolId: true },
    }),
  ]);

  const schools = new Set<string>();
  const staff: Where[] = [];
  const family: Where[] = [];

  for (const a of assignments) {
    const parent = a.role.key === (RoleKey.PARENT as string);
    if (a.schoolId) {
      schools.add(a.schoolId);
      (parent ? family : staff).push(schoolWide(a.schoolId));
    }
    if (a.branchId && !parent) staff.push(has('branchIds', a.branchId));
  }
  for (const s of teaching) {
    schools.add(s.schoolId);
    staff.push(has('sectionIds', s.id));
    if (s.status === 'ACTIVE') staff.push(classOf({ ...s, sectionId: s.id }));
  }
  for (const g of guardians) {
    schools.add(g.schoolId);
    family.push(has('guardianIds', g.id));
  }
  for (const link of children) {
    for (const e of link.student.enrollments) {
      const place: Place = { ...e, classId: e.section.classId };
      schools.add(place.schoolId);
      family.push(
        schoolWide(place.schoolId),
        has('branchIds', place.branchId),
        has('sectionIds', place.sectionId),
        classOf(place),
      );
    }
  }

  const any: Where[] = [...staff];
  if (family.length)
    any.push({
      AND: [
        { NOT: { audience: { path: ['staffOnly'], equals: true } } },
        { OR: dedupe(family) },
      ],
    });
  if (any.length === 0 || schools.size === 0) return null;
  return {
    AND: [
      activeNoticeWhere(day, now),
      { schoolId: { in: [...schools] } },
      { OR: dedupe(any) },
    ],
  };
}

/** Drops repeated clauses (two children in one section, etc.). */
function dedupe(clauses: Where[]): Where[] {
  const seen = new Set<string>();
  return clauses.filter((c) => {
    const key = JSON.stringify(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
