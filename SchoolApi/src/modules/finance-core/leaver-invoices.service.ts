import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { InvoiceLedgerService } from './invoice-ledger.service';
import { addMonths, periodOf } from './period';

export interface LeaverInvoices {
  /** DRAFT invoices for months after leaving, now CANCELLED. */
  cancelledIds: string[];
  /** Issued, unpaid invoices for months after leaving (need INVOICE_CANCEL). */
  openIds: string[];
}

/**
 * Audit F-07: when a student is withdrawn or transferred, their generated
 * invoices for months after the effective date are not owed. Drafts are
 * cancelled at once; issued ones are returned so the caller can list them or
 * route them for cancellation approval. Call inside the withdraw/transfer
 * transaction (students module).
 */
@Injectable()
export class LeaverInvoicesService {
  constructor(private readonly invoices: InvoiceLedgerService) {}

  async afterLeaving(
    tx: Prisma.TransactionClient,
    studentId: string,
    effectiveDate: Date,
    actorId: string | null,
  ): Promise<LeaverInvoices> {
    const firstUnowed = addMonths(periodOf(effectiveDate), 1);
    const rows = await tx.invoice.findMany({
      where: {
        studentId,
        source: 'GENERATED',
        period: { gte: firstUnowed },
        status: { in: ['DRAFT', 'ISSUED', 'OVERDUE'] },
        paidMinor: 0n,
      },
      select: { id: true, status: true },
    });
    const cancelledIds: string[] = [];
    for (const row of rows.filter((r) => r.status === 'DRAFT')) {
      await this.invoices.cancel(
        tx,
        row.id,
        'Student left the school',
        actorId,
      );
      cancelledIds.push(row.id);
    }
    return {
      cancelledIds,
      openIds: rows.filter((r) => r.status !== 'DRAFT').map((r) => r.id),
    };
  }
}
