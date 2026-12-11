import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import { DashboardRepository } from './dashboard.repository';

describe('DashboardRepository.users', () => {
  it('counts only staff sign-ins with a role in force, even for a global scope', async () => {
    const count = jest.fn().mockResolvedValue(3);
    const repository = new DashboardRepository({
      user: { count },
    } as unknown as PrismaService);
    await expect(repository.users(Scope.createGlobal(), {})).resolves.toBe(3);
    const where = (count.mock.calls[0] as [{ where: unknown }])[0].where;
    expect(where).toMatchObject({
      status: 'ACTIVE',
      roleAssignments: { some: expect.anything() as unknown },
    });
    expect(JSON.stringify(where)).toContain('"not":"PARENT"');
  });
});
