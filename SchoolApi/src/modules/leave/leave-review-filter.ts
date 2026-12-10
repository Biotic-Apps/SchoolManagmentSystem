import type { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { isPrincipal, isSuperAdmin } from '../../core/rbac/actor';
import type { Scope } from '../../core/rbac/scope/scope';

/**
 * Leave requests this user may decide (contract §3): student leave → class
 * teacher or principal; staff leave → principal; the principal's own leave →
 * super admin. Shared by the review list and the dashboard's pending count.
 */
export async function leaveReviewFilter(
  prisma: PrismaService,
  user: AuthUser,
  scope: Scope,
): Promise<Prisma.LeaveRequestWhereInput> {
  const notOwn = { requestedById: { not: user.id } };
  if (isSuperAdmin(user)) return notOwn;
  if (isPrincipal(user)) {
    return { AND: [notOwn, scope.managedBranchFilter()] };
  }
  const sections = await prisma.section.findMany({
    where: { classTeacher: { userId: user.id } },
    select: { id: true },
  });
  return {
    ...notOwn,
    kind: 'STUDENT',
    sectionId: { in: sections.map((s) => s.id) },
  };
}
