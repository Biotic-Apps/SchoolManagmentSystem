import { Injectable } from '@nestjs/common';
import type { IncomeCategory } from '../../generated/prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { invalid, notFound } from '../../core/common/errors/errors';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import { BranchAccess } from '../expenses/branch-access';
import { onDuplicate } from '../expenses/unique-conflict';
import { nextCatalogStatus } from '../finance-core/catalog-status';
import type {
  CreateIncomeCategoryDto,
  IncomeCategoryDto,
  IncomeCategoryQueryDto,
  UpdateIncomeCategoryDto,
} from './dto/income-category.dto';

const toDto = (row: IncomeCategory): IncomeCategoryDto => ({
  id: row.id,
  schoolId: row.schoolId,
  code: row.code,
  name: row.name,
  status: row.status,
});

function categoryCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 30);
}

@Injectable()
export class IncomeCategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly audit: AuditService,
  ) {}

  async list(
    scope: Scope,
    query: IncomeCategoryQueryDto,
  ): Promise<IncomeCategoryDto[]> {
    const schoolId = await this.access.school(scope, query);
    const rows = await this.prisma.incomeCategory.findMany({
      where: { schoolId, status: query.includeArchived ? undefined : 'ACTIVE' },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  async create(
    scope: Scope,
    dto: CreateIncomeCategoryDto,
  ): Promise<IncomeCategoryDto> {
    const schoolId = await this.access.schoolToManage(scope, dto);
    const name = dto.name.trim();
    const code = dto.code ?? categoryCode(name);
    if (code.length < 2) throw invalid('code cannot be derived from the name');
    const row = await this.prisma.incomeCategory
      .create({ data: { schoolId, code, name } })
      .catch(onDuplicate(`Income category ${code} already exists`));
    this.audit.stage({
      action: 'income_category.create',
      entityType: 'IncomeCategory',
      entityId: row.id,
      schoolId,
      after: toDto(row),
    });
    return toDto(row);
  }

  async update(
    scope: Scope,
    id: string,
    dto: UpdateIncomeCategoryDto,
  ): Promise<IncomeCategoryDto> {
    const before = await this.find(scope, id);
    const row = await this.prisma.incomeCategory.update({
      where: { id },
      data: { name: dto.name.trim() },
    });
    this.audit.stage({
      action: 'income_category.update',
      entityType: 'IncomeCategory',
      entityId: id,
      schoolId: row.schoolId,
      before: toDto(before),
      after: toDto(row),
    });
    return toDto(row);
  }

  /** Archive hides the category from pickers; recorded income keeps it. */
  async setStatus(
    scope: Scope,
    id: string,
    action: 'archive' | 'restore',
  ): Promise<IncomeCategoryDto> {
    const before = await this.find(scope, id);
    const status = nextCatalogStatus(before.status, action, 'Income category');
    const row = await this.prisma.incomeCategory.update({
      where: { id },
      data: { status },
    });
    this.audit.stage({
      action: `income_category.${action}`,
      entityType: 'IncomeCategory',
      entityId: id,
      schoolId: row.schoolId,
      before: { status: before.status },
      after: { status: row.status },
    });
    return toDto(row);
  }

  private async find(scope: Scope, id: string): Promise<IncomeCategory> {
    const row = await this.prisma.incomeCategory.findUnique({ where: { id } });
    if (!row) throw notFound('Income category');
    scope.assertReadSchool(row.schoolId);
    // Only writes load through here: they need manage scope (audit S17).
    await this.access.assertManageCatalogue(scope, row.schoolId);
    return row;
  }
}
