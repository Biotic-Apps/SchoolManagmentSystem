import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import { BranchAccess } from './branch-access';

const limited = (over: Partial<Parameters<typeof Scope.createLimited>[0]>) =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: [],
    memberSchoolIds: ['s1'],
    memberBranchIds: [],
    ...over,
  });

function setup(managedBranches: number) {
  const count = jest.fn().mockResolvedValue(managedBranches);
  const prisma = { branch: { count } } as unknown as PrismaService;
  return { access: new BranchAccess(prisma), count };
}

describe('BranchAccess.assertManageCatalogue (audit S17)', () => {
  it('lets school managers and branch managers of the school write', async () => {
    await expect(
      setup(0).access.assertManageCatalogue(
        limited({ schoolIds: ['s1'] }),
        's1',
      ),
    ).resolves.toBeUndefined();
    const { access, count } = setup(1);
    await expect(
      access.assertManageCatalogue(limited({ branchIds: ['b1'] }), 's1'),
    ).resolves.toBeUndefined();
    expect(count).toHaveBeenCalledWith({
      where: { schoolId: 's1', id: { in: ['b1'] } },
    });
  });

  it('refuses plain members (read scope only) and parents', async () => {
    await expect(
      setup(0).access.assertManageCatalogue(limited({}), 's1'),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup(1).access.assertManageCatalogue(
        limited({ branchIds: ['b1'], guardian: true }),
        's1',
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
});
