import { AppError } from '../../../core/common/errors/app-error';
import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type { BranchAccess } from '../branch-access';
import { DEFAULT_EXPENSE_CATEGORIES } from './default-categories';
import { ExpenseCategoriesService } from './expense-categories.service';

function setup(existing: { id: string } | null, row?: object) {
  const expenseCategory = {
    findFirst: jest.fn().mockResolvedValue(existing),
    createMany: jest.fn().mockResolvedValue({ count: 8 }),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(row ?? null),
    update: jest.fn(),
  };
  const prisma = { expenseCategory } as unknown as PrismaService;
  const access = {
    school: jest.fn().mockResolvedValue('s1'),
    schoolToManage: jest.fn().mockResolvedValue('s1'),
    assertManageCatalogue: jest.fn().mockResolvedValue(undefined),
  } as unknown as BranchAccess;
  const audit = { stage: jest.fn() } as unknown as AuditService;
  const scope = { assertReadSchool: jest.fn() } as unknown as Scope;
  return {
    service: new ExpenseCategoriesService(prisma, access, audit),
    expenseCategory,
    scope,
  };
}

describe('ExpenseCategoriesService', () => {
  it('seeds the documented defaults for a school without categories', async () => {
    const { service, expenseCategory, scope } = setup(null);
    await service.list(scope, {});
    expect(expenseCategory.createMany).toHaveBeenCalledWith({
      data: DEFAULT_EXPENSE_CATEGORIES.map(([code, name]) => ({
        schoolId: 's1',
        code,
        name,
      })),
      skipDuplicates: true,
    });
    expect(DEFAULT_EXPENSE_CATEGORIES.map(([code]) => code)).toEqual([
      'RENT',
      'UTILITIES',
      'SUPPLIES',
      'REPAIRS',
      'MAINTENANCE',
      'TRANSPORT',
      'SALARY_OTHER',
      'OTHER',
    ]);
  });

  it('does not seed again once the school has any category', async () => {
    const { service, expenseCategory, scope } = setup({ id: 'c1' });
    await service.list(scope, { includeArchived: true });
    expect(expenseCategory.createMany).not.toHaveBeenCalled();
    expect(expenseCategory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { schoolId: 's1', status: undefined } }),
    );
  });

  it('refuses to archive the purchase-order bill category', async () => {
    const { service, expenseCategory, scope } = setup(null, {
      id: 'c1',
      schoolId: 's1',
      code: 'SUPPLIES',
      name: 'Supplies',
      status: 'ACTIVE',
    });
    await expect(service.setStatus(scope, 'c1', 'archive')).rejects.toThrow(
      AppError,
    );
    expect(expenseCategory.update).not.toHaveBeenCalled();
  });
});
