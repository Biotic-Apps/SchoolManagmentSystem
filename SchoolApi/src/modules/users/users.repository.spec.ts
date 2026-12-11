import type { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import { UsersRepository } from './users.repository';

const repository = new UsersRepository({} as PrismaService);
const principalScope = Scope.createLimited({
  schoolIds: [],
  branchIds: ['b1'],
  sectionIds: [],
  memberSchoolIds: ['s1'],
  memberBranchIds: ['b1'],
});

describe('UsersRepository.visibleWhere', () => {
  it('limits nothing for a global scope', () => {
    expect(repository.visibleWhere(Scope.createGlobal())).toEqual({});
  });

  it('keeps users whose roles all ended visible to their school (I-9)', () => {
    const where = repository.visibleWhere(principalScope);
    const [withRoles, withoutRoles] = where.OR as Prisma.UserWhereInput[];
    expect(withRoles.roleAssignments?.some).toBeDefined();
    // Only users with no role in force, at least one (ended) role in scope ...
    expect(withoutRoles.roleAssignments?.none).toMatchObject({
      revokedAt: null,
    });
    expect(JSON.stringify(withoutRoles.roleAssignments?.some)).toContain('b1');
    // ... and never a senior role or a role elsewhere, active or ended.
    const guards = JSON.stringify(withoutRoles.AND);
    expect(guards).toContain('SUPER_ADMIN');
    expect(guards).toContain('PRINCIPAL');
    expect(guards).toContain('notIn');
    expect(guards).not.toContain('revokedAt');
  });
});
