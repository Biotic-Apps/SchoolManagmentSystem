import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../core/common/types/auth-user';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { ExpenseDto } from './dto/expense.dto';
import { ExpenseReader } from './expense-reader';
import { assertCancellable, removalOf } from './expense-rules';

/** Deleting drafts and cancelling approved-but-unpaid bills (never paid money). */
@Injectable()
export class ExpenseRemovalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: ExpenseReader,
    private readonly audit: AuditService,
  ) {}

  /** DRAFT/REJECTED only; returns null when the row was deleted outright. */
  async remove(
    user: AuthUser,
    scope: Scope,
    id: string,
    reason?: string,
  ): Promise<ExpenseDto | null> {
    await this.reader.findManaged(scope, id);
    const removed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id}::uuid FOR UPDATE`;
      const before = await this.reader.find(id, tx);
      const copies = await tx.expense.count({
        where: { recurringParentId: id },
      });
      const how = removalOf(before, copies);
      if (how === 'DELETE') {
        await tx.expense.delete({ where: { id } });
      } else {
        await tx.expense.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            cancelReason: reason ?? 'Deleted draft',
            cancelledAt: new Date(),
            cancelledById: user.id,
          },
        });
      }
      this.audit.stage({
        action: how === 'DELETE' ? 'expense.delete' : 'expense.cancel',
        entityType: 'Expense',
        entityId: id,
        schoolId: before.schoolId,
        branchId: before.branchId,
        before: this.reader.view(before),
        after: how === 'DELETE' ? undefined : { status: 'CANCELLED', reason },
      });
      return how === 'DELETE';
    });
    return removed ? null : this.reader.viewById(id);
  }

  /** APPROVED with nothing paid → CANCELLED, with the reason kept on the bill. */
  async cancel(
    user: AuthUser,
    scope: Scope,
    id: string,
    reason: string,
  ): Promise<ExpenseDto> {
    await this.reader.findManaged(scope, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id}::uuid FOR UPDATE`;
      const before = await tx.expense.findUniqueOrThrow({ where: { id } });
      assertCancellable(before);
      await tx.expense.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelReason: reason,
          cancelledAt: new Date(),
          cancelledById: user.id,
        },
      });
      this.audit.stage({
        action: 'expense.cancel',
        entityType: 'Expense',
        entityId: id,
        schoolId: before.schoolId,
        branchId: before.branchId,
        before: {
          status: before.status,
          amountMinor: Number(before.amountMinor),
        },
        after: { status: 'CANCELLED', reason },
      });
    });
    return this.reader.viewById(id);
  }
}
