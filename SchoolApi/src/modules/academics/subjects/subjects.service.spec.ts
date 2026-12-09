import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope } from '../../../core/rbac/scope/scope';
import type { ClassCurriculumRepository } from '../classes/class-curriculum.repository';
import { SchoolDataAccess } from '../school-data-access';
import type { SubjectsRepository } from './subjects.repository';
import { SubjectsService } from './subjects.service';

describe('SubjectsService.update scope (audit S17)', () => {
  it('refuses a teacher who only reads the school', async () => {
    const prisma = { branch: { count: jest.fn().mockResolvedValue(0) } };
    const repository = {
      findById: jest.fn().mockResolvedValue({ id: 'sub', schoolId: 's1' }),
      update: jest.fn(),
    };
    const service = new SubjectsService(
      prisma as unknown as PrismaService,
      repository as unknown as SubjectsRepository,
      {} as ClassCurriculumRepository,
      new SchoolDataAccess(prisma as unknown as PrismaService),
      { stage: jest.fn() } as unknown as AuditService,
    );
    const teacher = Scope.createLimited({
      schoolIds: [],
      branchIds: [],
      sectionIds: ['sec'],
      memberSchoolIds: ['s1'],
      memberBranchIds: ['b1'],
    });
    await expect(
      service.update({ id: 'u' } as AuthUser, teacher, 'sub', { name: 'X' }),
    ).rejects.toThrow();
    expect(repository.update).not.toHaveBeenCalled();
  });
});
