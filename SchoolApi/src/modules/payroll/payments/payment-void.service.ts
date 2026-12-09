import { Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service';
import {
  conflict,
  forbidden,
  invalid,
  notFound,
} from '../../../core/common/errors/errors';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { RoleKey } from '../../../core/rbac/role-key.enum';
import type { Scope } from '../../../core/rbac/scope/scope';
import { PayrollAccess } from '../payroll-access.service';
import type { PayrollRunDto } from '../runs/dto/run.dto';
import { RunViewService } from '../runs/run-view.service';
import {
  assertNotOwnSalary,
  lineStatusOf,
  runStatusAfterVoid,
} from './line-payment';

/** Runs whose salary payments may still be voided (CLOSED is final). */
const VOIDABLE_RUN_STATUSES = ['APPROVED', 'PARTIALLY_PAID', 'PAID'];

/**
 * POST /payroll/runs/:id/payments/:paymentId/void (payroll.approve), audit
 * F-04: a wrong or duplicate salary payment is voided, not deleted. The row
 * keeps who/why/when; the line's paid amount and status and the run status
 * are restored so the right amount can be paid again. Four-eyes: the person
 * who recorded the payment (or is paid by it) cannot void it, except a super
 * admin for a payment they did not receive.
 */
@Injectable()
export class PayrollPaymentVoidService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PayrollAccess,
    private readonly view: RunViewService,
    private readonly audit: AuditService,
  ) {}

  async void(
    user: AuthUser,
    scope: Scope,
    runId: string,
    paymentId: string,
    reason: string,
  ): Promise<PayrollRunDto> {
    const run = await this.access.run(scope, runId);
    const voidReason = reason.trim();
    if (!voidReason) throw invalid('A reason is required');
    const payment = await this.prisma.payrollPayment.findUnique({
      where: { id: paymentId },
    });
    if (!payment || payment.runId !== run.id) throw notFound('Payment');
    if (payment.voidedAt) throw conflict('This payment is already voided');
    const payee = await this.prisma.staff.findUnique({
      where: { id: payment.staffId },
      select: { userId: true },
    });
    assertNotOwnSalary(payee?.userId, user.id);
    if (
      payment.paidById === user.id &&
      user.activeRole !== String(RoleKey.SUPER_ADMIN)
    ) {
      throw forbidden(
        'You recorded this payment; another approver must void it',
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Same lock as recording a payment: line totals and run status.
      await tx.$queryRaw`SELECT id FROM payroll_runs WHERE id = ${run.id}::uuid FOR UPDATE`;
      const current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: run.id },
      });
      if (!VOIDABLE_RUN_STATUSES.includes(current.status)) {
        throw conflict(`Payments of a ${current.status} run cannot be voided`);
      }
      const voided = await tx.payrollPayment.updateMany({
        where: { id: payment.id, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedById: user.id,
          voidReason,
        },
      });
      if (voided.count === 0) throw conflict('Payment changed, reload');
      const line = await tx.payrollLine.findUniqueOrThrow({
        where: { id: payment.lineId },
      });
      const paid = line.paidMinor - payment.amountMinor;
      if (paid < 0n) throw conflict('Line paid amount is inconsistent');
      await tx.payrollLine.update({
        where: { id: line.id },
        data: { paidMinor: paid, status: lineStatusOf(line.netMinor, paid) },
      });
      const lines = await tx.payrollLine.findMany({
        where: { runId: run.id },
        select: { status: true, paidMinor: true },
      });
      const status = runStatusAfterVoid(lines);
      await tx.payrollRun.update({
        where: { id: run.id },
        data: { status, version: { increment: 1 } },
      });
      return { before: current.status, status, line, paid };
    });

    this.audit.stage({
      action: 'payroll.payment_void',
      entityType: 'PayrollPayment',
      entityId: payment.id,
      schoolId: run.schoolId,
      branchId: run.branchId,
      before: {
        runStatus: result.before,
        linePaidMinor: Number(result.line.paidMinor),
        amountMinor: Number(payment.amountMinor),
        method: payment.method,
        reference: payment.reference,
        paidById: payment.paidById,
      },
      after: {
        voided: true,
        reason: voidReason,
        linePaidMinor: Number(result.paid),
        runStatus: result.status,
      },
    });
    return this.view.one(run.id);
  }
}
