import { ErrorCode } from '../../core/common/errors/error-code.enum';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { ScopeService } from '../../core/rbac/scope/scope.service';
import { GuardianAccessService } from './guardian-access.service';

/** Principal of branch A of school-1 only. */
const branchA = ScopeService.resolve([
  {
    id: 'a',
    roleId: 'r',
    roleKey: 'PRINCIPAL',
    roleName: 'Principal',
    scopeType: 'BRANCH',
    schoolId: 'school-1',
    schoolName: null,
    branchId: 'A',
    branchName: null,
    sectionId: null,
    subjectId: null,
    validFrom: new Date(0).toISOString(),
    validUntil: null,
  },
]);

const link = (studentId: string, branchId: string) => ({
  studentId,
  student: {
    id: studentId,
    enrollments: [
      { status: 'ACTIVE', branchId, schoolId: 'school-1', sectionId: 's' },
    ],
  },
});

const guardian = (id: string, links: ReturnType<typeof link>[]) => ({
  id,
  userId: 'parent-1',
  schoolId: 'school-1',
  studentLinks: links,
});

function serviceWith(
  row: ReturnType<typeof guardian>,
  profiles: ReturnType<typeof guardian>[],
) {
  const prisma = {
    guardian: {
      findUnique: jest.fn().mockResolvedValue(row),
      findMany: jest.fn().mockResolvedValue(profiles),
    },
  };
  return new GuardianAccessService(prisma as unknown as PrismaService);
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code,
  );

describe('GuardianAccessService.manageLogin (audit S17)', () => {
  it('allows a login whose children are all in managed branches', async () => {
    const row = guardian('g-1', [link('st-1', 'A'), link('st-2', 'A')]);
    expect(
      await codeOf(serviceWith(row, [row]).manageLogin(branchA, 'g-1')),
    ).toBe('ok');
  });

  it('refuses when the same guardian also has a child in another branch', async () => {
    const row = guardian('g-1', [link('st-1', 'A'), link('st-2', 'B')]);
    const service = serviceWith(row, [row]);
    // `manage` alone (any one child in scope) would allow it.
    expect(await codeOf(service.manage(branchA, 'g-1'))).toBe('ok');
    expect(await codeOf(service.manageLogin(branchA, 'g-1'))).toBe(
      ErrorCode.FORBIDDEN_SCOPE,
    );
  });

  it('refuses when another guardian profile of the login has out-of-scope children', async () => {
    const row = guardian('g-1', [link('st-1', 'A')]);
    const other = guardian('g-2', [link('st-9', 'B')]);
    expect(
      await codeOf(serviceWith(row, [row, other]).manageLogin(branchA, 'g-1')),
    ).toBe(ErrorCode.FORBIDDEN_SCOPE);
  });
});
