import { Injectable, Logger } from '@nestjs/common';
import type { Invoice } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { formatDate } from '../../../core/common/dates';
import { AppError } from '../../../core/common/errors/app-error';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { NotificationService } from '../../../core/notifications/notification.service';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { InvoiceLedgerService } from '../../finance-core/invoice-ledger.service';
import { formatMinor } from '../../finance-core/money';
import { SchoolPeopleService } from '../../school-day/school-people.service';
import type { InvoiceIssueResultDto } from './dto/invoice.dto';
import {
  billableForPeriod,
  type BillingEnrollment,
} from './enrollment-billing';

/**
 * DRAFT → ISSUED, one transaction per invoice (ledger posting + advance
 * credit); failures are reported per invoice and do not stop the batch.
 */
@Injectable()
export class InvoiceIssueService {
  private readonly logger = new Logger(InvoiceIssueService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoiceLedgerService,
    private readonly people: SchoolPeopleService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async issue(
    user: AuthUser,
    scope: Scope,
    invoiceIds: string[],
  ): Promise<InvoiceIssueResultDto> {
    const rows = await this.prisma.invoice.findMany({
      where: { id: { in: invoiceIds } },
      select: {
        id: true,
        schoolId: true,
        branchId: true,
        status: true,
        source: true,
        period: true,
        studentId: true,
      },
    });
    const enrollments = await this.enrollmentsOf(rows);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const issued: Invoice[] = [];
    const failed: { id: string; reason: string }[] = [];
    for (const id of invoiceIds) {
      const row = byId.get(id);
      if (!row || scope.guardian) {
        failed.push({ id, reason: 'Invoice not found' });
        continue;
      }
      if (
        !scope.canManageBranch({ id: row.branchId, schoolId: row.schoolId })
      ) {
        failed.push({ id, reason: 'Outside your scope' });
        continue;
      }
      if (row.status !== 'DRAFT') {
        failed.push({ id, reason: `Invoice is ${row.status}, not DRAFT` });
        continue;
      }
      if (
        row.source === 'GENERATED' &&
        row.period &&
        !billableForPeriod(
          enrollments.get(`${row.studentId}:${row.branchId}`) ?? [],
          row.period,
        )
      ) {
        // The student left before this month (audit F-07): the draft is
        // cancelled instead of issued, so no charge or late fee follows.
        await this.cancelForLeaver(user, row);
        failed.push({
          id,
          reason:
            'Student is no longer enrolled for this month; draft cancelled',
        });
        continue;
      }
      try {
        const invoice = await this.prisma.$transaction((tx) =>
          this.invoices.issue(tx, id, user.id),
        );
        issued.push(invoice);
        this.audit.stage({
          action: 'invoice.issue',
          entityType: 'Invoice',
          entityId: id,
          schoolId: invoice.schoolId,
          branchId: invoice.branchId,
          before: { status: 'DRAFT' },
          after: { status: invoice.status, totalMinor: invoice.totalMinor },
        });
      } catch (error) {
        const reason =
          error instanceof AppError ? error.message : 'Could not issue';
        if (!(error instanceof AppError)) this.logger.error(error);
        failed.push({ id, reason });
      }
    }
    await this.notify(issued);
    return {
      issued: issued.length,
      issuedIds: issued.map((i) => i.id),
      failed,
    };
  }

  private async enrollmentsOf(
    rows: { studentId: string; branchId: string; source: string }[],
  ): Promise<Map<string, BillingEnrollment[]>> {
    const generated = rows.filter((r) => r.source === 'GENERATED');
    if (generated.length === 0) return new Map();
    const found = await this.prisma.enrollment.findMany({
      where: {
        studentId: { in: [...new Set(generated.map((r) => r.studentId))] },
      },
      select: {
        studentId: true,
        branchId: true,
        status: true,
        startDate: true,
        endDate: true,
      },
    });
    const map = new Map<string, BillingEnrollment[]>();
    for (const e of found) {
      const key = `${e.studentId}:${e.branchId}`;
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return map;
  }

  private async cancelForLeaver(
    user: AuthUser,
    row: { id: string; schoolId: string; branchId: string },
  ): Promise<void> {
    const reason = 'Student withdrawn before the billed month';
    await this.prisma.$transaction((tx) =>
      this.invoices.cancel(tx, row.id, reason, user.id),
    );
    this.audit.stage({
      action: 'invoice.cancel',
      entityType: 'Invoice',
      entityId: row.id,
      schoolId: row.schoolId,
      branchId: row.branchId,
      before: { status: 'DRAFT' },
      after: { status: 'CANCELLED', reason },
    });
  }

  private async notify(invoices: Invoice[]): Promise<void> {
    if (invoices.length === 0) return;
    const guardians = await this.people.guardiansByStudent([
      ...new Set(invoices.map((i) => i.studentId)),
    ]);
    for (const invoice of invoices) {
      await this.notifications.notify({
        userIds: guardians.get(invoice.studentId) ?? [],
        category: 'FEE',
        title: 'Fee invoice issued',
        body: `Invoice ${invoice.invoiceNo} of ${formatMinor(invoice.totalMinor, invoice.currency)} is due on ${formatDate(invoice.dueDate)}.`,
        data: { invoiceId: invoice.id, studentId: invoice.studentId },
      });
    }
  }
}
