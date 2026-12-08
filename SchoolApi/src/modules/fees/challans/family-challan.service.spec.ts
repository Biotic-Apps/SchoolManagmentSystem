import { Scope } from '../../../core/rbac/scope/scope';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { ChallanSource } from './challan-source.service';
import { FamilyChallanService } from './family-challan.service';

const SCHOOL = 'school-1';
const BRANCH = 'branch-1';

const parentScope = (studentIds: string[]) =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: [],
    memberSchoolIds: [SCHOOL],
    memberBranchIds: [BRANCH],
    studentIds,
    guardian: true,
  });

function setup(
  links: string[] = [],
  invoices: { id: string; branchId: string }[] = [],
) {
  const invoiceFind = jest.fn().mockResolvedValue(invoices);
  const prisma = {
    guardian: {
      findFirst: jest.fn().mockResolvedValue({ id: 'g-other', name: 'Other' }),
    },
    studentGuardian: {
      findMany: jest
        .fn()
        .mockResolvedValue(links.map((studentId) => ({ studentId }))),
    },
    invoice: { findMany: invoiceFind },
  } as unknown as PrismaService;
  const source = {
    school: jest.fn((branchId: string) =>
      Promise.resolve({ branchName: branchId }),
    ),
    views: jest.fn().mockResolvedValue([]),
  };
  const service = new FamilyChallanService(
    prisma,
    source as unknown as ChallanSource,
  );
  return { service, invoiceFind, source };
}

const whereOf = (fn: jest.Mock) =>
  (fn.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;

describe('FamilyChallanService access', () => {
  it("a parent asking for another family's students gets 404 and nothing is read", async () => {
    const { service, invoiceFind } = setup();
    await expect(
      service.forStudents(parentScope(['mine']), ['someone-else'], BRANCH),
    ).rejects.toMatchObject({ status: 404 });
    expect(invoiceFind).not.toHaveBeenCalled();
  });

  it("a parent passing another guardian's id gets 404", async () => {
    const { service, invoiceFind } = setup(['someone-else']);
    await expect(
      service.forGuardian(parentScope(['mine']), 'g-other', BRANCH),
    ).rejects.toMatchObject({ status: 404 });
    expect(invoiceFind).not.toHaveBeenCalled();
  });

  it('a parent may print their own children', async () => {
    const { service, invoiceFind } = setup();
    // No open invoices -> 400 after the query: access was granted.
    await expect(
      service.forStudents(parentScope(['mine']), ['mine'], BRANCH),
    ).rejects.toMatchObject({ status: 400 });
    expect(invoiceFind).toHaveBeenCalledTimes(1);
  });

  it('staff queries are limited to their schools/branches', async () => {
    const { service, invoiceFind } = setup();
    const principal = Scope.createLimited({
      schoolIds: [SCHOOL],
      branchIds: [],
      sectionIds: [],
      memberSchoolIds: [SCHOOL],
      memberBranchIds: [],
    });
    await expect(
      service.forStudents(principal, ['s1'], BRANCH),
    ).rejects.toMatchObject({ status: 400 });
    const where = (invoiceFind.mock.calls[0] as [{ where: object }])[0].where;
    expect(where).toMatchObject({
      OR: [{ schoolId: { in: [SCHOOL] } }, { branchId: { in: [] } }],
    });
  });

  it("a parent's own family query is not narrowed by staff branch scope (regression: always empty)", async () => {
    // A GUARDIAN assignment carries no managed schools/branches: branchFilter() matched nothing.
    const scope = Scope.createLimited({
      schoolIds: [],
      branchIds: [],
      sectionIds: [],
      memberSchoolIds: [SCHOOL],
      memberBranchIds: [],
      studentIds: ['ali', 'zainab'],
      guardian: true,
    });
    const { service, invoiceFind, source } = setup(
      ['ali', 'zainab'],
      [{ id: 'inv-1', branchId: BRANCH }],
    );
    await expect(
      service.forGuardian(scope, 'g-own', BRANCH),
    ).resolves.toMatchObject({ pages: 0 });
    const where = whereOf(invoiceFind);
    expect(where).not.toHaveProperty('OR');
    expect(where).toMatchObject({
      studentId: { in: ['ali', 'zainab'] },
      branchId: BRANCH,
    });
    expect(source.views).toHaveBeenCalledWith(['inv-1'], {
      branchName: BRANCH,
    });
  });

  it('without a branch, prints every branch with its own header', async () => {
    const { service, invoiceFind, source } = setup(
      [],
      [
        { id: 'a1', branchId: 'b1' },
        { id: 'z1', branchId: 'b2' },
        { id: 'a2', branchId: 'b1' },
      ],
    );
    await service.forStudents(parentScope(['a', 'z']), ['a', 'z']);
    expect(whereOf(invoiceFind)).not.toHaveProperty('branchId');
    expect(source.school).toHaveBeenCalledTimes(2);
    expect(source.views).toHaveBeenNthCalledWith(1, ['a1', 'a2'], {
      branchName: 'b1',
    });
    expect(source.views).toHaveBeenNthCalledWith(2, ['z1'], {
      branchName: 'b2',
    });
  });
});
