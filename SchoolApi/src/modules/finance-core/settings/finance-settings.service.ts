import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { formatDate, parseDate } from '../../../core/common/dates';
import {
  forbidden,
  invalid,
  notFound,
} from '../../../core/common/errors/errors';
import { schoolDate } from '../../../core/common/school-time';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { isPrincipal, isSuperAdmin } from '../../../core/rbac/actor';
import type { Scope } from '../../../core/rbac/scope/scope';
import {
  assertBooksOpen,
  BOOKS_CLOSED_KEY,
  financeRules,
  MAX_ADVANCE_KEY,
  principalOnlyChange,
  type FinanceRules,
} from './finance-settings';

export interface FinanceSettingsView {
  branchId: string;
  booksClosedUntil: string | null;
  maxAdvanceMinor: number;
}

export interface UpdateFinanceSettings {
  branchId: string;
  booksClosedUntil?: string | null;
  maxAdvanceMinor?: number;
}

type Db = Prisma.TransactionClient | PrismaService;

/** Per-branch finance rules: books-closed date and advance limit. */
@Injectable()
export class FinanceSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async rules(branchId: string, db: Db = this.prisma): Promise<FinanceRules> {
    const rows = await db.branchSetting.findMany({
      where: { branchId, key: { in: [BOOKS_CLOSED_KEY, MAX_ADVANCE_KEY] } },
      select: { key: true, value: true },
    });
    return financeRules(rows);
  }

  /** Throws RECORD_LOCKED when `date` is inside the branch's closed books. */
  async assertOpen(
    branchId: string,
    date: Date,
    what: string,
    db: Db = this.prisma,
  ): Promise<void> {
    assertBooksOpen(await this.rules(branchId, db), date, what);
  }

  async get(scope: Scope, branchId: string): Promise<FinanceSettingsView> {
    await this.branch(scope, branchId, false);
    return this.view(branchId, await this.rules(branchId));
  }

  async update(
    user: AuthUser,
    scope: Scope,
    dto: UpdateFinanceSettings,
  ): Promise<FinanceSettingsView> {
    const branch = await this.branch(scope, dto.branchId, true);
    const before = await this.rules(branch.id);
    // fees.approve (accountants too) may close the books further; reopening
    // or changing the advance limit is for the principal or super admin.
    const restricted = principalOnlyChange(before, dto);
    if (restricted && !isPrincipal(user) && !isSuperAdmin(user)) {
      throw forbidden(restricted);
    }
    if (
      dto.booksClosedUntil &&
      parseDate(dto.booksClosedUntil) >= parseDate(schoolDate())
    ) {
      throw invalid('Books can only be closed up to yesterday');
    }
    await this.prisma.$transaction(async (tx) => {
      if (dto.booksClosedUntil !== undefined) {
        await this.put(
          tx,
          branch.id,
          BOOKS_CLOSED_KEY,
          dto.booksClosedUntil,
          user.id,
        );
      }
      if (dto.maxAdvanceMinor !== undefined) {
        await this.put(
          tx,
          branch.id,
          MAX_ADVANCE_KEY,
          dto.maxAdvanceMinor,
          user.id,
        );
      }
    });
    const after = await this.rules(branch.id);
    this.audit.stage({
      action: 'finance.settings.update',
      entityType: 'Branch',
      entityId: branch.id,
      schoolId: branch.schoolId,
      branchId: branch.id,
      before: this.view(branch.id, before),
      after: this.view(branch.id, after),
    });
    return this.view(branch.id, after);
  }

  private async put(
    tx: Prisma.TransactionClient,
    branchId: string,
    key: string,
    value: string | number | null,
    userId: string,
  ): Promise<void> {
    if (value === null) {
      await tx.branchSetting.deleteMany({ where: { branchId, key } });
      return;
    }
    await tx.branchSetting.upsert({
      where: { branchId_key: { branchId, key } },
      create: { branchId, key, value, updatedById: userId },
      update: { value, updatedById: userId },
    });
  }

  private async branch(scope: Scope, branchId: string, manage: boolean) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, schoolId: true },
    });
    if (!branch) throw notFound('Branch');
    if (manage) scope.assertManageBranch(branch);
    else scope.assertReadBranch(branch);
    return branch;
  }

  private view(branchId: string, rules: FinanceRules): FinanceSettingsView {
    return {
      branchId,
      booksClosedUntil: rules.booksClosedUntil
        ? formatDate(rules.booksClosedUntil)
        : null,
      maxAdvanceMinor: Number(rules.maxAdvanceMinor),
    };
  }
}
