import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope } from '../../../core/rbac/scope/scope';
import { SiblingDiscountsService } from './sibling-discounts.service';

const SCHOOL = 'school-1';
const user = { id: 'user-1' } as AuthUser;
const rule = {
  id: 'rule-1',
  schoolId: SCHOOL,
  childIndex: 4,
  percentOff: 3,
  status: 'ACTIVE',
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

/** Branch-scoped accountant: member of the school, manages one branch only. */
const accountant = Scope.createLimited({
  schoolIds: [],
  branchIds: ['branch-1'],
  sectionIds: [],
  memberSchoolIds: [SCHOOL],
  memberBranchIds: ['branch-1'],
});
const schoolAdmin = Scope.createLimited({
  schoolIds: [SCHOOL],
  branchIds: [],
  sectionIds: [],
  memberSchoolIds: [SCHOOL],
  memberBranchIds: [],
});
const otherSchool = Scope.createLimited({
  schoolIds: ['school-2'],
  branchIds: [],
  sectionIds: [],
  memberSchoolIds: ['school-2'],
  memberBranchIds: [],
});
const parent = Scope.createLimited({
  schoolIds: [],
  branchIds: [],
  sectionIds: [],
  memberSchoolIds: [SCHOOL],
  memberBranchIds: [],
  studentIds: ['s1'],
  guardian: true,
});

function setup(found: typeof rule | null = rule) {
  const siblingDiscount = {
    findFirst: jest.fn().mockResolvedValue(found),
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest.fn((args: { data: object }) =>
      Promise.resolve({ ...rule, ...args.data }),
    ),
    update: jest.fn((args: { data: object }) =>
      Promise.resolve({ ...rule, ...args.data }),
    ),
  };
  const prisma = { siblingDiscount } as unknown as PrismaService;
  return { service: new SiblingDiscountsService(prisma), siblingDiscount };
}

const whereOf = (fn: jest.Mock) =>
  (fn.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;

describe('SiblingDiscountsService scope', () => {
  it('global super admin can edit a rule (regression: 404 from an empty schoolIds filter)', async () => {
    const { service, siblingDiscount } = setup();
    await expect(
      service.update(user, Scope.createGlobal(), rule.id, { percentOff: 5 }),
    ).resolves.toMatchObject({ id: rule.id, percentOff: 5 });
    expect(whereOf(siblingDiscount.findFirst)).toEqual({
      id: rule.id,
      status: 'ACTIVE',
    });
  });

  it('a branch accountant can no longer change school-wide rules (audit S17)', async () => {
    const { service, siblingDiscount } = setup();
    await expect(
      service.create(user, accountant, {
        schoolId: SCHOOL,
        childIndex: 3,
        percentOff: 100,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.update(user, accountant, rule.id, { percentOff: 100 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.remove(user, accountant, rule.id),
    ).rejects.toMatchObject({ status: 403 });
    expect(siblingDiscount.update).not.toHaveBeenCalled();
    expect(siblingDiscount.create).not.toHaveBeenCalled();
  });

  it('a school-level manager can add, edit and remove rules', async () => {
    const { service, siblingDiscount } = setup();
    await expect(
      service.create(user, schoolAdmin, {
        schoolId: SCHOOL,
        childIndex: 3,
        percentOff: 5,
      }),
    ).resolves.toMatchObject({ childIndex: 3 });
    await service.update(user, schoolAdmin, rule.id, { percentOff: 4 });
    await service.remove(user, schoolAdmin, rule.id);
    expect(siblingDiscount.update).toHaveBeenLastCalledWith({
      where: { id: rule.id },
      data: { status: 'ARCHIVED', updatedById: user.id },
    });
  });

  it("staff of another school cannot see or add the school's rules", async () => {
    const { service } = setup(null);
    await expect(
      service.remove(user, otherSchool, rule.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.create(user, otherSchool, {
        schoolId: SCHOOL,
        childIndex: 2,
        percentOff: 5,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('parents can never manage rules', async () => {
    const { service, siblingDiscount } = setup();
    await expect(
      service.update(user, parent, rule.id, { percentOff: 50 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.create(user, parent, {
        schoolId: SCHOOL,
        childIndex: 2,
        percentOff: 50,
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(siblingDiscount.update).not.toHaveBeenCalled();
    expect(siblingDiscount.create).not.toHaveBeenCalled();
  });
});
