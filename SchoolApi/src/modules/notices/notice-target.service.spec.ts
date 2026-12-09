import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import { NoticeTargetService } from './notice-target.service';

const SCHOOL = '0193a000-0000-7000-8000-000000000001';

function setup() {
  const prisma = { staff: { findUnique: jest.fn().mockResolvedValue(null) } };
  return new NoticeTargetService(prisma as unknown as PrismaService);
}

describe('NoticeTargetService school-wide notices', () => {
  const superAdmin = { id: 'sa', assignments: [] } as unknown as AuthUser;

  it('lets a super admin address the whole school they name', async () => {
    const origin = await setup().validate(superAdmin, Scope.createGlobal(), {
      schoolWide: true,
      schoolId: SCHOOL,
    });
    expect(origin).toMatchObject({ schoolId: SCHOOL, branchId: null });
    expect(origin.audience.schoolWide).toBe(true);
  });

  it('still refuses when no school can be determined', async () => {
    await expect(
      setup().validate(superAdmin, Scope.createGlobal(), { schoolWide: true }),
    ).rejects.toThrow('Cannot determine the school of the notice');
  });

  it('refuses a school outside the author scope', async () => {
    const principal = Scope.createLimited({
      schoolIds: [],
      branchIds: ['b'],
      sectionIds: [],
      memberSchoolIds: ['other'],
      memberBranchIds: ['b'],
    });
    await expect(
      setup().validate(superAdmin, principal, {
        schoolWide: true,
        schoolId: SCHOOL,
      }),
    ).rejects.toThrow();
  });
});

describe('NoticeTargetService whole-branch notices (audit S11)', () => {
  const author = { id: 'u', assignments: [] } as unknown as AuthUser;
  const branch = { id: 'b', schoolId: SCHOOL };
  function withBranch() {
    const prisma = {
      staff: { findUnique: jest.fn().mockResolvedValue(null) },
      branch: { findMany: jest.fn().mockResolvedValue([branch]) },
    };
    return new NoticeTargetService(prisma as unknown as PrismaService);
  }

  it('refuses a teacher who is only a branch member through a section', async () => {
    const teacher = Scope.createLimited({
      schoolIds: [],
      branchIds: [],
      sectionIds: ['sec'],
      memberSchoolIds: [SCHOOL],
      memberBranchIds: ['b'],
    });
    await expect(
      withBranch().validate(author, teacher, { branchIds: ['b'] }),
    ).rejects.toThrow('Only branch managers may address a whole branch');
  });

  it('lets the branch manager address the branch', async () => {
    const principal = Scope.createLimited({
      schoolIds: [],
      branchIds: ['b'],
      sectionIds: [],
      memberSchoolIds: [SCHOOL],
      memberBranchIds: ['b'],
    });
    const origin = await withBranch().validate(author, principal, {
      branchIds: ['b'],
    });
    expect(origin).toMatchObject({ schoolId: SCHOOL, branchId: 'b' });
  });
});
