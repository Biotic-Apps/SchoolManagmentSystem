import { forbidden } from '../../../core/common/errors/errors';
import { RoleKey } from '../../../core/rbac/role-key.enum';

/** Payroll seniority: lower is higher. Everyone else is staff (no rank). */
const RANK: Partial<Record<string, number>> = {
  [RoleKey.SUPER_ADMIN]: 0,
  [RoleKey.PRINCIPAL]: 1,
  [RoleKey.COORDINATOR]: 2,
};
const STAFF = 3;

const rankOf = (roles: readonly string[]): number =>
  Math.min(STAFF, ...roles.map((role) => RANK[role] ?? STAFF));

export interface StructureTarget {
  /** Roles the staff member holds right now. */
  roles: readonly string[];
  /** The staff member is the branch's principal (Branch.principalUserId). */
  isBranchPrincipal: boolean;
}

/**
 * Nobody sets the pay of someone at or above their own level — like payroll
 * approval, which routes the principal's line to super admin. A principal's
 * salary is set by a super admin; a coordinator's by the principal or a super
 * admin. Ordinary staff can be set by any payroll editor.
 */
export function assertMayChangeStructure(
  callerRole: string,
  target: StructureTarget,
): void {
  const caller = rankOf([callerRole]);
  if (caller === 0) return;
  const rank = target.isBranchPrincipal
    ? Math.min(1, rankOf(target.roles))
    : rankOf(target.roles);
  if (rank < STAFF && rank <= caller) {
    throw forbidden(
      rank <= 1
        ? "Only a super admin can change the principal's salary structure"
        : "Only the principal or a super admin can change a coordinator's salary structure",
    );
  }
}
