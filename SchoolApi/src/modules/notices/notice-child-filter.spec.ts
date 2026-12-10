import type { Prisma } from '../../generated/prisma/client';
import {
  childNoticeFilter,
  childNoticeWhere,
  type NoticeChild,
} from './notice-child-filter';

const zainab: NoticeChild = {
  schoolId: 'school',
  branchId: 'branch',
  classId: 'grade-2',
  sectionId: 'grade-2-a',
};

describe('childNoticeWhere', () => {
  it("keeps school-wide notices and those of the child's branch, class and section", () => {
    expect(childNoticeWhere(zainab)).toEqual({
      schoolId: 'school',
      OR: [
        { audience: { path: ['schoolWide'], equals: true } },
        { audience: { path: ['branchIds'], array_contains: ['branch'] } },
        { audience: { path: ['classIds'], array_contains: ['grade-2'] } },
        { audience: { path: ['sectionIds'], array_contains: ['grade-2-a'] } },
      ],
    });
  });

  it('keeps notices addressed to the parent as a guardian', () => {
    const where = childNoticeWhere(zainab, ['g1']);
    expect(where.OR).toContainEqual({
      audience: { path: ['guardianIds'], array_contains: ['g1'] },
    });
  });

  it("never matches another class's section (e.g. Grade 1-A)", () => {
    const filters = JSON.stringify(childNoticeWhere(zainab));
    expect(filters).not.toContain('grade-1');
  });
});

describe('childNoticeFilter', () => {
  const db = (enrollment: unknown) => ({
    enrollment: { findFirst: jest.fn().mockResolvedValue(enrollment) },
    guardian: { findMany: jest.fn().mockResolvedValue([{ id: 'g1' }]) },
  });

  it("reads the child's active placement and the parent's guardian records", async () => {
    const mock = db({
      schoolId: 'school',
      branchId: 'branch',
      sectionId: 'grade-2-a',
      section: { classId: 'grade-2' },
    });
    const where = await childNoticeFilter(
      mock as unknown as Prisma.TransactionClient,
      'user-1',
      'kid-1',
    );
    expect(mock.enrollment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId: 'kid-1', status: 'ACTIVE' },
      }),
    );
    expect(mock.guardian.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
    expect(where).toEqual(childNoticeWhere(zainab, ['g1']));
  });

  it('is null for a child with no active enrollment', async () => {
    const where = await childNoticeFilter(
      db(null) as unknown as Prisma.TransactionClient,
      'user-1',
      'kid-1',
    );
    expect(where).toBeNull();
  });
});
