import { parseDate } from '../../core/common/dates';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../core/prisma/prisma.service';
import {
  activeNoticeWhere,
  LATE_JOIN_DAYS,
  liveNoticeWhere,
} from './notice-live-audience';

type Where = Prisma.NoticeWhereInput;

/** The columns of a notice the filters look at. */
interface Row {
  id: string;
  schoolId: string;
  branchId: string | null;
  status: string;
  expiresOn: Date | null;
  publishedAt: Date | null;
  audience: Record<string, unknown>;
}

/**
 * Evaluates the subset of `NoticeWhereInput` the late-joiner filter uses
 * against an in-memory notice, so the tests check who sees what rather than
 * the exact shape of the Prisma query.
 */
function matches(row: Row, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'AND') return (cond as Where[]).every((w) => matches(row, w));
    if (key === 'OR') return (cond as Where[]).some((w) => matches(row, w));
    if (key === 'NOT') return !matches(row, cond as Where);
    if (key === 'audience') {
      const c = cond as {
        path: string[];
        equals?: unknown;
        array_contains?: unknown[];
      };
      const value = row.audience[c.path[0]];
      if ('equals' in c) return value === c.equals;
      return (
        Array.isArray(value) &&
        (c.array_contains ?? []).every((x) => value.includes(x))
      );
    }
    return field(row[key as keyof Row], cond);
  });
}

function field(value: unknown, cond: unknown): boolean {
  if (cond === null) return value === null;
  if (typeof cond !== 'object') return value === cond;
  const c = cond as { in?: unknown[]; gte?: Date };
  if (c.in) return c.in.includes(value);
  if (c.gte) return value instanceof Date && value >= c.gte;
  throw new Error(`Unsupported filter ${JSON.stringify(cond)}`);
}

const day = parseDate('2026-12-11');
const daysAgo = (n: number) => new Date(day.getTime() - n * 86_400_000);
const inDays = (n: number) => new Date(day.getTime() + n * 86_400_000);

const notice = (over: Partial<Row> = {}): Row => ({
  id: 'n1',
  schoolId: 'school',
  branchId: 'branch',
  status: 'PUBLISHED',
  expiresOn: inDays(7),
  publishedAt: daysAgo(3),
  audience: {
    schoolWide: false,
    branchIds: [],
    classIds: [],
    sectionIds: ['5-a'],
    staffOnly: false,
    guardianIds: [],
  },
  ...over,
});

const audience = (over: Record<string, unknown>) => ({
  ...notice().audience,
  sectionIds: [],
  ...over,
});

interface Links {
  assignments?: unknown[];
  sections?: unknown[];
  children?: unknown[];
  guardians?: unknown[];
}

function db(links: Links) {
  return {
    roleAssignment: {
      findMany: jest.fn().mockResolvedValue(links.assignments ?? []),
    },
    section: { findMany: jest.fn().mockResolvedValue(links.sections ?? []) },
    studentGuardian: {
      findMany: jest.fn().mockResolvedValue(links.children ?? []),
    },
    guardian: { findMany: jest.fn().mockResolvedValue(links.guardians ?? []) },
  } as unknown as PrismaService;
}

/** A parent whose child was admitted (or moved) to `sectionId` after publishing. */
const parentIn = (sectionId: string, classId = '5', branchId = 'branch') =>
  db({
    assignments: [
      { schoolId: 'school', branchId: null, role: { key: 'PARENT' } },
    ],
    guardians: [{ id: 'g1', schoolId: 'school' }],
    children: [
      {
        student: {
          enrollments: [
            {
              schoolId: 'school',
              branchId,
              sectionId,
              section: { classId },
            },
          ],
        },
      },
    ],
  });

async function sees(links: PrismaService, row: Row): Promise<boolean> {
  const where = await liveNoticeWhere(links, 'user', day);
  return where !== null && matches(row, where);
}

describe('liveNoticeWhere: late-joining parent', () => {
  it('sees an active notice of the section the child joined', async () => {
    expect(await sees(parentIn('5-a'), notice())).toBe(true);
  });

  it("does not see a notice of another section, nor another branch's class notice", async () => {
    expect(await sees(parentIn('6-b', '6'), notice())).toBe(false);
    const classNotice = notice({
      branchId: 'other-branch',
      audience: audience({ classIds: ['5'] }),
    });
    expect(await sees(parentIn('5-a'), classNotice)).toBe(false);
    expect(
      await sees(parentIn('5-a'), { ...classNotice, branchId: 'branch' }),
    ).toBe(true);
  });

  it('sees school-wide, branch, class and by-name notices of the family', async () => {
    const parent = parentIn('5-a');
    for (const a of [
      { schoolWide: true },
      { branchIds: ['branch'] },
      { classIds: ['5'] },
      { guardianIds: ['g1'] },
    ])
      expect(
        await sees(parent, notice({ branchId: null, audience: audience(a) })),
      ).toBe(true);
    expect(
      await sees(
        parent,
        notice({
          schoolId: 'other-school',
          audience: audience({ schoolWide: true }),
        }),
      ),
    ).toBe(false);
  });

  it('never sees a staff-only notice', async () => {
    const staffOnly = notice({
      audience: audience({ sectionIds: ['5-a'], staffOnly: true }),
    });
    expect(await sees(parentIn('5-a'), staffOnly)).toBe(false);
  });

  it('does not see an expired, withdrawn or old notice', async () => {
    const parent = parentIn('5-a');
    expect(await sees(parent, notice({ expiresOn: daysAgo(1) }))).toBe(false);
    // Withdrawing (and the nightly expiry job) set EXPIRED.
    expect(await sees(parent, notice({ status: 'EXPIRED' }))).toBe(false);
    expect(await sees(parent, notice({ status: 'DRAFT' }))).toBe(false);
    // No expiry date: active for LATE_JOIN_DAYS after publishing.
    expect(
      await sees(parent, notice({ expiresOn: null, publishedAt: daysAgo(5) })),
    ).toBe(true);
    expect(
      await sees(
        parent,
        notice({ expiresOn: null, publishedAt: daysAgo(LATE_JOIN_DAYS + 1) }),
      ),
    ).toBe(false);
  });

  it('is null for a user in no audience (no extra clause in the list)', async () => {
    expect(await liveNoticeWhere(db({}), 'user', day)).toBeNull();
  });
});

describe('liveNoticeWhere: late-joining staff', () => {
  const teacher = db({
    assignments: [
      { schoolId: 'school', branchId: 'branch', role: { key: 'TEACHER' } },
    ],
    sections: [
      {
        id: '5-a',
        schoolId: 'school',
        branchId: 'branch',
        classId: '5',
        status: 'ACTIVE',
      },
    ],
  });

  it('sees notices of their branch, school and sections, staff-only included', async () => {
    for (const a of [
      { branchIds: ['branch'], staffOnly: true },
      { schoolWide: true },
      { sectionIds: ['5-a'], staffOnly: true },
      { classIds: ['5'] },
    ])
      expect(await sees(teacher, notice({ audience: audience(a) }))).toBe(true);
  });

  it("does not see another branch's or section's notices", async () => {
    expect(
      await sees(
        teacher,
        notice({ audience: audience({ branchIds: ['b2'] }) }),
      ),
    ).toBe(false);
    expect(
      await sees(
        teacher,
        notice({ audience: audience({ sectionIds: ['6-b'] }) }),
      ),
    ).toBe(false);
  });

  it('a parent-only role does not reach branch notices (staff only, as at publishing)', async () => {
    const parentRole = db({
      assignments: [
        { schoolId: null, branchId: 'branch', role: { key: 'PARENT' } },
      ],
    });
    expect(await liveNoticeWhere(parentRole, 'user', day)).toBeNull();
  });
});

describe('activeNoticeWhere', () => {
  it('keeps undated notices for LATE_JOIN_DAYS only', () => {
    const where = activeNoticeWhere(day, day);
    expect(
      matches(
        notice({ expiresOn: null, publishedAt: daysAgo(LATE_JOIN_DAYS) }),
        where,
      ),
    ).toBe(true);
    expect(matches(notice({ expiresOn: day }), where)).toBe(true);
  });
});
