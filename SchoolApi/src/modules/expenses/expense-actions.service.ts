import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service';
import { formatDate, parseDate } from '../../core/common/dates';
import { conflict, forbidden, notFound } from '../../core/common/errors/errors';
import { assertNotFutureDay } from '../../core/common/time-checks';
import type { AuthUser } from '../../core/common/types/auth-user';
import {
  ClientRequestService,
  isDuplicateKey,
} from '../../core/idempotency/client-request.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import { FinanceSettingsService } from '../finance-core/settings/finance-settings.service';
import type { ExpensePaymentInputDto } from './dto/expense-input.dto';
import type { ExpenseDto } from './dto/expense.dto';
import { ExpenseReader } from './expense-reader';
import {
  applyExpensePayment,
  EDITABLE_STATUSES,
  PAYABLE_STATUSES,
  voidExpensePayment,
} from './expense-rules';
import { ExpenseSubmission } from './expense-submission';

/** Submit for approval and record (partial) payments. */
@Injectable()
export class ExpenseActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: ExpenseReader,
    private readonly submission: ExpenseSubmission,
    private readonly audit: AuditService,
    private readonly requests: ClientRequestService,
    private readonly finance: FinanceSettingsService,
  ) {}

  async submit(user: AuthUser, scope: Scope, id: string): Promise<ExpenseDto> {
    await this.reader.findManaged(scope, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id}::uuid FOR UPDATE`;
      const expense = await tx.expense.findUniqueOrThrow({ where: { id } });
      if (!EDITABLE_STATUSES.includes(expense.status)) {
        throw conflict(`Expense is already ${expense.status}`);
      }
      // Drafts saved before the bill-date check existed may still be future-dated.
      assertNotFutureDay(formatDate(expense.billDate), 'The bill date');
      await this.submission.submit(tx, user, expense);
    });
    return this.reader.viewById(id);
  }

  async pay(
    user: AuthUser,
    scope: Scope,
    id: string,
    dto: ExpensePaymentInputDto,
  ): Promise<ExpenseDto> {
    assertNotFutureDay(dto.paidOn, 'The payment date');
    const key = {
      userId: user.id,
      clientRequestId: dto.clientRequestId,
      action: 'expenses.pay',
    };
    // A retried or double-clicked POST pays once (audit F-04).
    if (await this.requests.seen(key)) return this.reader.viewById(id);
    const found = await this.reader.findManaged(scope, id);
    // Period lock (audit F-12): no payment dated inside closed books.
    await this.finance.assertOpen(
      found.branchId,
      parseDate(dto.paidOn),
      'an expense payment',
    );
    const payment = await this.prisma
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id}::uuid FOR UPDATE`;
        const expense = await tx.expense.findUniqueOrThrow({ where: { id } });
        if (!PAYABLE_STATUSES.includes(expense.status)) {
          throw conflict(
            `Expense is ${expense.status}; only approved bills can be paid`,
          );
        }
        const outcome = applyExpensePayment(
          expense.amountMinor,
          expense.paidMinor,
          BigInt(dto.amountMinor),
        );
        const row = await tx.expensePayment.create({
          data: {
            expenseId: id,
            amountMinor: BigInt(dto.amountMinor),
            method: dto.method,
            reference: dto.reference?.trim() || null,
            paidOn: parseDate(dto.paidOn),
            paidById: user.id,
          },
        });
        await tx.expense.update({
          where: { id },
          data: { paidMinor: outcome.paidMinor, status: outcome.status },
        });
        this.audit.stage({
          action: 'expense.payment',
          entityType: 'Expense',
          entityId: id,
          schoolId: expense.schoolId,
          branchId: expense.branchId,
          before: {
            paidMinor: Number(expense.paidMinor),
            status: expense.status,
          },
          after: {
            paymentId: row.id,
            amountMinor: dto.amountMinor,
            method: dto.method,
            paidMinor: Number(outcome.paidMinor),
            status: outcome.status,
          },
        });
        await this.requests.remember(tx, key, row.id);
        return row;
      })
      .catch(async (error: unknown) => {
        if (isDuplicateKey(error) && (await this.requests.seen(key)))
          return null;
        throw error;
      });
    return this.reader.viewById(payment?.expenseId ?? id);
  }

  /**
   * Voids a wrong expense payment (audit F-04): an approver's call, never the
   * person who recorded it. The row stays with who/why/when, the bill's paid
   * amount drops and P&L takes the money out in the month of the void, so a
   * closed month is not rewritten (F-12).
   */
  async voidPayment(
    user: AuthUser,
    scope: Scope,
    id: string,
    paymentId: string,
    reason: string,
  ): Promise<ExpenseDto> {
    await this.reader.findManaged(scope, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM expenses WHERE id = ${id}::uuid FOR UPDATE`;
      const expense = await tx.expense.findUniqueOrThrow({ where: { id } });
      const payment = await tx.expensePayment.findFirst({
        where: { id: paymentId, expenseId: id },
      });
      if (!payment) throw notFound('Expense payment');
      if (payment.voidedAt) throw conflict('The payment is already voided');
      if (payment.paidById === user.id)
        throw forbidden('Someone else must void a payment you recorded');
      const outcome = voidExpensePayment(
        expense.status,
        expense.paidMinor,
        payment.amountMinor,
      );
      const voided = await tx.expensePayment.updateMany({
        where: { id: paymentId, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (voided.count === 0) throw conflict('The payment changed, reload');
      await tx.expense.update({
        where: { id },
        data: { paidMinor: outcome.paidMinor, status: outcome.status },
      });
      this.audit.stage({
        action: 'expense.payment.void',
        entityType: 'Expense',
        entityId: id,
        schoolId: expense.schoolId,
        branchId: expense.branchId,
        before: {
          paidMinor: Number(expense.paidMinor),
          status: expense.status,
        },
        after: {
          paymentId,
          amountMinor: Number(payment.amountMinor),
          paidMinor: Number(outcome.paidMinor),
          status: outcome.status,
          reason,
        },
      });
    });
    return this.reader.viewById(id);
  }
}
