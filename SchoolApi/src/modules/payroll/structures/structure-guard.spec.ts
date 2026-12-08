import { RoleKey } from '../../../core/rbac/role-key.enum';
import { assertMayChangeStructure } from './structure-guard';

const staff = { roles: [RoleKey.TEACHER], isBranchPrincipal: false };
const principal = { roles: [RoleKey.PRINCIPAL], isBranchPrincipal: true };
const coordinator = { roles: [RoleKey.COORDINATOR], isBranchPrincipal: false };

describe('assertMayChangeStructure', () => {
  it("lets only a super admin change the principal's salary", () => {
    for (const role of [
      RoleKey.COORDINATOR,
      RoleKey.ACCOUNTANT,
      RoleKey.PRINCIPAL,
    ]) {
      expect(() => assertMayChangeStructure(role, principal)).toThrow(
        "Only a super admin can change the principal's salary structure",
      );
    }
    expect(() =>
      assertMayChangeStructure(RoleKey.SUPER_ADMIN, principal),
    ).not.toThrow();
  });

  it('treats the branch principal as principal even without the role', () => {
    expect(() =>
      assertMayChangeStructure(RoleKey.COORDINATOR, {
        roles: [RoleKey.TEACHER],
        isBranchPrincipal: true,
      }),
    ).toThrow();
  });

  it("keeps a coordinator's salary to the principal or super admin", () => {
    expect(() =>
      assertMayChangeStructure(RoleKey.COORDINATOR, coordinator),
    ).toThrow();
    expect(() =>
      assertMayChangeStructure(RoleKey.ACCOUNTANT, coordinator),
    ).toThrow();
    expect(() =>
      assertMayChangeStructure(RoleKey.PRINCIPAL, coordinator),
    ).not.toThrow();
  });

  it('lets any payroll editor set ordinary staff pay', () => {
    for (const role of [
      RoleKey.ACCOUNTANT,
      RoleKey.COORDINATOR,
      RoleKey.PRINCIPAL,
    ]) {
      expect(() => assertMayChangeStructure(role, staff)).not.toThrow();
    }
  });
});
