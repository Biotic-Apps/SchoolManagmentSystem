import { Injectable } from '@nestjs/common';
import type {
  FeeHead,
  Payment,
  Prisma,
} from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { formatDate, parseDate } from '../../../core/common/dates';
import { schoolDate } from '../../../core/common/school-time';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { InvoiceLedgerService } from '../../finance-core/invoice-ledger.service';
import type { CounterMethod } from '../payments/dto/payment.dto';
import { PaymentFollowup } from '../payments/payment-followup';
import { PaymentRecorder } from '../payments/payment-recorder';

/** Admission fee taken at the desk when an application is confirmed. */
export interface AdmissionFeeInput {
  schoolId: string;
  branchId: string;
  sessionId: string;
  sectionId: string;
  classId: string;
  studentId: string;
  amountMinor: bigint;
  /** How it was received, as on Record payment. */
  method: CounterMethod;
  /** Cheque number or bank / online transaction id, if any. */
  reference?: string | null;
  actorId: string;
}

/**
 * Books an admission fee received at confirmation in finance (audit
 * students I-2): a one-off invoice on the ADMISSION fee head, issued, and a
 * payment in the mode the desk recorded settling it, so the money shows in
 * collections, the day's cash (when paid in cash), the student's ledger and
 * the P&L. Runs inside the caller's transaction under Record payment's rules:
 * if the books are locked, or the money is cash and the cash day is closed,
 * the whole confirmation is refused rather than taking money the books never
 * see.
 *
 * The fee goes on the school's ADMISSION fee head (created on first use as an
 * ordinary head, so it can be renamed or used in a plan): a plan's ONCE item
 * on that head is then not billed again (generation skips ONCE heads already
 * billed).
 */
@Injectable()
export class AdmissionFeeBooking {
  constructor(
    private readonly invoices: InvoiceLedgerService,
    private readonly recorder: PaymentRecorder,
    private readonly followup: PaymentFollowup,
    private readonly audit: AuditService,
  ) {}

  async book(
    tx: Prisma.TransactionClient,
    input: AdmissionFeeInput,
  ): Promise<Payment | null> {
    if (input.amountMinor <= 0n) return null;
    const today = parseDate(schoolDate());
    const head = await admissionFeeHead(tx, input.schoolId);
    const draft = await this.invoices.create(tx, {
      schoolId: input.schoolId,
      branchId: input.branchId,
      sessionId: input.sessionId,
      studentId: input.studentId,
      sectionId: input.sectionId,
      classId: input.classId,
      period: null,
      source: 'ADHOC',
      dueDate: today,
      lines: [
        {
          feeHeadId: head.id,
          description: 'Admission fee',
          amountMinor: input.amountMinor,
        },
      ],
      createdById: input.actorId,
    });
    const invoice = await this.invoices.issue(tx, draft.id, input.actorId);
    const payment = await this.recorder.record(tx, {
      studentId: input.studentId,
      branchId: input.branchId,
      amountMinor: input.amountMinor,
      method: input.method,
      reference: input.reference?.trim() || null,
      receivedOn: today,
      receivedById: input.actorId,
      allocations: [{ invoiceId: invoice.id, amountMinor: input.amountMinor }],
    });
    this.audit.stage({
      action: 'invoice.create_adhoc',
      entityType: 'Invoice',
      entityId: invoice.id,
      schoolId: invoice.schoolId,
      branchId: invoice.branchId,
      after: {
        invoiceNo: invoice.invoiceNo,
        totalMinor: Number(invoice.totalMinor),
        admissionFee: true,
      },
    });
    this.audit.stage({
      action: 'payment.record',
      entityType: 'Payment',
      entityId: payment.id,
      schoolId: payment.schoolId,
      branchId: payment.branchId,
      after: {
        receiptNo: payment.receiptNo,
        amountMinor: Number(payment.amountMinor),
        method: payment.method,
        receivedOn: formatDate(payment.receivedOn),
        invoiceNo: invoice.invoiceNo,
        admissionFee: true,
      },
    });
    return payment;
  }

  /** After commit: receipt PDF and the guardians' fee-received alert. */
  afterCommit(user: AuthUser, payment: Payment, studentName: string) {
    return this.followup.afterRecord(user, payment, studentName);
  }
}

export const ADMISSION_FEE_HEAD_CODE = 'ADMISSION';

/** The school's ADMISSION fee head, created on first use. */
export function admissionFeeHead(
  tx: Prisma.TransactionClient,
  schoolId: string,
): Promise<FeeHead> {
  return tx.feeHead.upsert({
    where: { schoolId_code: { schoolId, code: ADMISSION_FEE_HEAD_CODE } },
    create: {
      schoolId,
      code: ADMISSION_FEE_HEAD_CODE,
      name: 'Admission fee',
      kind: 'ONE_TIME',
      refundable: false,
    },
    update: {},
  });
}
