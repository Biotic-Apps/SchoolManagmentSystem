import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { parseDate } from '../../../core/common/dates';
import { schoolDate } from '../../../core/common/school-time';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type { ExpenseDto } from '../../expenses/dto/expense.dto';
import { ExpenseReader } from '../../expenses/expense-reader';
import { ExpenseSubmission } from '../../expenses/expense-submission';
import { planBill } from './po-math';
import { PurchasingViews } from './purchasing-views';

const BILL_CATEGORY = 'SUPPLIES';

/**
 * Turns received goods of a purchase order into a vendor bill (Expense,
 * SUBMITTED). An order can be billed per delivery; it becomes BILLED once
 * fully received and billed.
 */
@Injectable()
export class PoBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly views: PurchasingViews,
    private readonly expenses: ExpenseReader,
    private readonly submission: ExpenseSubmission,
    private readonly audit: AuditService,
  ) {}

  async bill(user: AuthUser, scope: Scope, id: string): Promise<ExpenseDto> {
    await this.views.findOrder(scope, id);
    const expenseId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${id}::uuid FOR UPDATE`;
      const order = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: { lines: true },
      });
      // Several bills per order (audit F-09): each bills the received value
      // not already on a live bill; cancelled bills no longer count.
      const billed = await tx.expense.aggregate({
        where: { purchaseOrderId: id, status: { not: 'CANCELLED' } },
        _sum: { amountMinor: true },
      });
      const plan = planBill(
        order.status,
        order.lines,
        billed._sum.amountMinor ?? 0n,
      );
      const amount = plan.amountMinor;
      const category = await this.category(tx, order.schoolId);
      const expense = await tx.expense.create({
        data: {
          schoolId: order.schoolId,
          branchId: order.branchId,
          categoryId: category.id,
          vendorId: order.vendorId,
          title: `Purchase order ${order.poNo}`,
          amountMinor: amount,
          billDate: parseDate(schoolDate()),
          purchaseOrderId: order.id,
          createdById: user.id,
        },
      });
      await this.submission.submit(tx, user, expense);
      if (plan.status !== order.status) {
        await tx.purchaseOrder.update({
          where: { id },
          data: { status: plan.status },
        });
      }
      this.audit.stage({
        action: 'purchase_order.bill',
        entityType: 'PurchaseOrder',
        entityId: id,
        schoolId: order.schoolId,
        branchId: order.branchId,
        before: { status: order.status },
        after: {
          status: plan.status,
          expenseId: expense.id,
          amountMinor: Number(amount),
        },
      });
      return expense.id;
    });
    return this.expenses.viewById(expenseId);
  }

  /**
   * Purchase-order bills always go to the school's SUPPLIES category (one of
   * the documented default categories), created on first use rather than
   * falling back to an unrelated category such as Repairs.
   */
  private category(tx: Prisma.TransactionClient, schoolId: string) {
    return tx.expenseCategory.upsert({
      where: { schoolId_code: { schoolId, code: BILL_CATEGORY } },
      update: {},
      create: { schoolId, code: BILL_CATEGORY, name: 'Supplies' },
    });
  }
}
