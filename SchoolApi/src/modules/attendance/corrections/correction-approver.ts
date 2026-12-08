import type { AuthUser } from '../../../core/common/types/auth-user';
import { isPrincipal } from '../../../core/rbac/actor';
import { RoleKey } from '../../../core/rbac/role-key.enum';

/**
 * Who approves an attendance correction / late register: the principal, or
 * the super admin when the principal asks (nobody decides their own request;
 * same routing as a principal's own leave). A school-level request
 * (`branchId` null) so the super admin's inbox lists it.
 */
export function correctionApprover(
  user: AuthUser,
  branchId: string,
): { approverRole: RoleKey; branchId: string | null } {
  return isPrincipal(user)
    ? { approverRole: RoleKey.SUPER_ADMIN, branchId: null }
    : { approverRole: RoleKey.PRINCIPAL, branchId };
}
