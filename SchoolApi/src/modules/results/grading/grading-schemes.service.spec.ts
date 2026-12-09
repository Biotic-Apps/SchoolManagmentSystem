import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { ScopeService } from '../../../core/rbac/scope/scope.service';
import type { ActiveAssignment } from '../../../core/rbac/access/active-assignment';
import { GradingSchemesService } from './grading-schemes.service';

describe('GradingSchemesService.list (audit S17)', () => {
  it("limits parents to their own school's schemes", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new GradingSchemesService(
      {
        gradingScheme: { findMany },
        user: { findMany: jest.fn().mockResolvedValue([]) },
      } as unknown as PrismaService,
      {} as AuditService,
    );
    const parent = ScopeService.resolve(
      [
        {
          roleKey: 'PARENT',
          scopeType: 'GUARDIAN',
          schoolId: 's1',
          branchId: null,
          sectionId: null,
          subjectId: null,
        } as unknown as ActiveAssignment,
      ],
      ['st'],
    );
    await service.list(parent, {});
    const [query] = findMany.mock.calls[0] as [{ where: { AND: unknown } }];
    expect(query.where.AND).toEqual([{ schoolId: { in: ['s1'] } }]);
  });
});
