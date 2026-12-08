import type { Prisma } from '../../generated/prisma/client';
import { RoleKey } from '../../core/rbac/role-key.enum';

export interface AssigneeTarget {
  schoolId: string;
  branchId: string | null;
}

/**
 * Who may handle a complaint: an active user holding a current staff role
 * (never a guardian/self scope) that grants `complaints.view` and covers the
 * complaint — global, the complaint's school, or its branch. Anyone else
 * (another family's parent, another school's staff) is refused like an
 * unknown id, so the check leaks nothing.
 */
export function assignableUserWhere(
  userId: string,
  target: AssigneeTarget,
  now = new Date(),
): Prisma.UserWhereInput {
  const coverage: Prisma.RoleAssignmentWhereInput[] = [
    { scopeType: 'GLOBAL' },
    { scopeType: 'SCHOOL', schoolId: target.schoolId },
  ];
  coverage.push(
    target.branchId
      ? {
          scopeType: { in: ['BRANCH', 'SECTION', 'SUBJECT_SECTION'] },
          schoolId: target.schoolId,
          branchId: target.branchId,
        }
      : {
          scopeType: { in: ['BRANCH', 'SECTION', 'SUBJECT_SECTION'] },
          schoolId: target.schoolId,
        },
  );
  return {
    id: userId,
    status: 'ACTIVE',
    roleAssignments: {
      some: {
        revokedAt: null,
        validFrom: { lte: now },
        AND: [
          { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
          { OR: coverage },
        ],
        role: {
          status: 'ACTIVE',
          key: { not: RoleKey.PARENT },
          permissions: { some: { permissionKey: 'complaints.view' } },
        },
      },
    },
  };
}
