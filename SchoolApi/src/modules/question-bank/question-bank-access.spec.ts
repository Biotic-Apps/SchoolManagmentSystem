import { Scope } from '../../core/rbac/scope/scope';
import { ScopeService } from '../../core/rbac/scope/scope.service';
import type { ActiveAssignment } from '../../core/rbac/access/active-assignment';
import { canEditBankItem, canWriteSchoolBank } from './question-bank-access';

function scopeOf(
  roleKey: string,
  scopeType: ActiveAssignment['scopeType'],
  extra: Partial<ActiveAssignment> = {},
): Scope {
  return ScopeService.resolve([
    {
      id: 'a',
      roleId: 'r',
      roleKey,
      roleName: roleKey,
      scopeType,
      schoolId: 'school-1',
      schoolName: 'S',
      branchId: 'branch-1',
      branchName: 'B',
      sectionId: scopeType === 'BRANCH' ? null : 'sec-1',
      subjectId: scopeType === 'SUBJECT_SECTION' ? 'sub-1' : null,
      validFrom: '2026-01-01T00:00:00.000Z',
      validUntil: null,
      ...extra,
    },
  ]);
}

const principal = scopeOf('PRINCIPAL', 'BRANCH');
const coordinator = scopeOf('COORDINATOR', 'BRANCH');
const teacher = scopeOf('TEACHER', 'SUBJECT_SECTION');

describe('canWriteSchoolBank', () => {
  it.each([
    ['principal', principal],
    ['coordinator', coordinator],
    ['teacher', teacher],
  ])('lets a branch/section-scoped %s write to their own school', (_, s) => {
    expect(canWriteSchoolBank(s, 'school-1')).toBe(true);
  });

  it('keeps other schools out of reach', () => {
    for (const s of [principal, coordinator, teacher]) {
      expect(canWriteSchoolBank(s, 'school-2')).toBe(false);
    }
  });

  it('never lets a guardian write', () => {
    const parent = scopeOf('PARENT', 'GUARDIAN', { branchId: null });
    expect(canWriteSchoolBank(parent, 'school-1')).toBe(false);
  });

  it('allows a global super admin anywhere', () => {
    expect(canWriteSchoolBank(Scope.createGlobal(), 'any')).toBe(true);
  });
});

describe('canEditBankItem', () => {
  const item = { schoolId: 'school-1', createdById: 'someone-else' };

  it('branch leaders edit any item of their school', () => {
    expect(canEditBankItem(principal, 'me', item)).toBe(true);
    expect(canEditBankItem(coordinator, 'me', item)).toBe(true);
  });

  it('teachers edit only their own items', () => {
    expect(canEditBankItem(teacher, 'me', item)).toBe(false);
    expect(canEditBankItem(teacher, 'me', { ...item, createdById: 'me' })).toBe(
      true,
    );
  });

  it('nobody edits another school items', () => {
    const other = { schoolId: 'school-2', createdById: 'me' };
    expect(canEditBankItem(principal, 'me', other)).toBe(false);
    expect(canEditBankItem(teacher, 'me', other)).toBe(false);
  });
});
