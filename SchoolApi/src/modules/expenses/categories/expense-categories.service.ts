import { Injectable } from '@nestjs/common';
import type { ExpenseCategory } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import {
  conflict,
  invalid,
  notFound,
} from '../../../core/common/errors/errors';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { nextCatalogStatus } from '../../finance-core/catalog-status';
import { BranchAccess } from '../branch-access';
import { onDuplicate } from '../unique-conflict';
import { categoryCode } from './category-code';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  PO_BILL_CATEGORY,
} from './default-categories';
import type {
  CreateExpenseCategoryDto,
  ExpenseCategoryDto,
  ExpenseCategoryQueryDto,
  UpdateExpenseCategoryDto,
} from './expense-category.dto';

const toDto = (row: ExpenseCategory): ExpenseCategoryDto => ({
  id: row.id,
  schoolId: row.schoolId,
  code: row.code,
  name: row.name,
  status: row.status,
});

/** Default categories (seeded on first use) plus school-defined ones (unique code). */
@Injectable()
export class ExpenseCategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly audit: AuditService,
  ) {}

  async list(
    scope: Scope,
    query: ExpenseCategoryQueryDto,
  ): Promise<ExpenseCategoryDto[]> {
    const schoolId = await this.access.school(scope, query);
    await this.ensureDefaults(schoolId);
    const rows = await this.prisma.expenseCategory.findMany({
      where: {
        schoolId,
        status: query.includeArchived ? undefined : 'ACTIVE',
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  /**
   * A school without any expense category (new school) gets the documented
   * defaults. Idempotent: skips codes that already exist.
   */
  async ensureDefaults(schoolId: string): Promise<void> {
    const any = await this.prisma.expenseCategory.findFirst({
      where: { schoolId },
      select: { id: true },
    });
    if (any) return;
    await this.prisma.expenseCategory.createMany({
      data: DEFAULT_EXPENSE_CATEGORIES.map(([code, name]) => ({
        schoolId,
        code,
        name,
      })),
      skipDuplicates: true,
    });
  }

  async create(
    scope: Scope,
    dto: CreateExpenseCategoryDto,
  ): Promise<ExpenseCategoryDto> {
    const schoolId = await this.access.schoolToManage(scope, dto);
    const name = dto.name.trim();
    const code = dto.code ?? categoryCode(name);
    if (code.length < 2) throw invalid('code cannot be derived from the name');
    const row = await this.prisma.expenseCategory
      .create({ data: { schoolId, code, name } })
      .catch(onDuplicate(`Expense category ${code} already exists`));
    this.audit.stage({
      action: 'expense_category.create',
      entityType: 'ExpenseCategory',
      entityId: row.id,
      schoolId,
      after: toDto(row),
    });
    return toDto(row);
  }

  async update(
    scope: Scope,
    id: string,
    dto: UpdateExpenseCategoryDto,
  ): Promise<ExpenseCategoryDto> {
    const before = await this.find(scope, id);
    const row = await this.prisma.expenseCategory.update({
      where: { id },
      data: { name: dto.name.trim() },
    });
    this.audit.stage({
      action: 'expense_category.update',
      entityType: 'ExpenseCategory',
      entityId: id,
      schoolId: row.schoolId,
      before: toDto(before),
      after: toDto(row),
    });
    return toDto(row);
  }

  /** Archive hides the category from pickers; expenses keep pointing at it. */
  async setStatus(
    scope: Scope,
    id: string,
    action: 'archive' | 'restore',
  ): Promise<ExpenseCategoryDto> {
    const before = await this.find(scope, id);
    if (action === 'archive' && before.code === PO_BILL_CATEGORY) {
      throw conflict(
        'Supplies is used for purchase-order bills and cannot be archived',
      );
    }
    const status = nextCatalogStatus(before.status, action, 'Expense category');
    const row = await this.prisma.expenseCategory.update({
      where: { id },
      data: { status },
    });
    this.audit.stage({
      action: `expense_category.${action}`,
      entityType: 'ExpenseCategory',
      entityId: id,
      schoolId: row.schoolId,
      before: { status: before.status },
      after: { status: row.status },
    });
    return toDto(row);
  }

  private async find(scope: Scope, id: string): Promise<ExpenseCategory> {
    const row = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!row) throw notFound('Expense category');
    scope.assertReadSchool(row.schoolId);
    // Only writes load through here: they need manage scope (audit S17).
    await this.access.assertManageCatalogue(scope, row.schoolId);
    return row;
  }
}
