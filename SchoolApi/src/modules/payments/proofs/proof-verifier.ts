import { formatMinor } from '../../finance-core/money';
import { Injectable } from '@nestjs/common';
import type { PaymentProof, Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../../core/audit/audit.service';
import { conflict, invalid } from '../../../core/common/errors/errors';
import type { AuthUser } from '../../../core/common/types/auth-user';
import { PrismaService } from '../../../core/prisma/prisma.service';
import type { Allocation } from '../../finance-core/allocation';
import { balanceOf, OPEN_STATUSES } from '../../finance-core/invoice-state';
import { LedgerService } from '../../finance-core/ledger.service';
import { minBig } from '../../finance-core/money';
import { PaymentFollowup } from '../payments/payment-followup';
import { PaymentRecorder } from '../payments/payment-recorder';

export interface VerifyOptions {
  note?: string;
  /** Corrected amount (≤ the claimed amount); default the claimed amount. */
  amountMinor?: bigint;
  confirmDuplicateReference?: boolean;
}

/** The amount a proof is verified for (audit F-06): 1 ≤ amount ≤ claimed. */
export function verifiedAmount(claimed: bigint, corrected?: bigint): bigint {
  if (corrected === undefined) return claimed;
  if (corrected <= 0n || corrected > claimed) {
    throw invalid(
      `The verified amount must be more than zero and at most the claimed ${formatMinor(claimed, 'Rs')}`,
      {
        claimedMinor: Number(claimed),
      },
    );
  }
  return corrected;
}

/**
 * SUBMITTED → VERIFIED in one transaction with the payment it creates: the
 * proof's invoice gets up to its current balance, the rest is advance credit.
 */
@Injectable()
export class ProofVerifier {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly recorder: PaymentRecorder,
    private readonly followup: PaymentFollowup,
    private readonly audit: AuditService,
  ) {}

  async verify(
    user: AuthUser,
    proof: PaymentProof,
    receivedOn: Date,
    options: VerifyOptions = {},
  ): Promise<void> {
    const note = options.note;
    const amountMinor = verifiedAmount(proof.amountMinor, options.amountMinor);
    const payment = await this.prisma.$transaction(async (tx) => {
      await this.ledger.lockStudent(tx, proof.studentId);
      if (!options.confirmDuplicateReference) {
        await this.assertNewReference(tx, proof);
      }
      const claimed = await tx.paymentProof.updateMany({
        where: { id: proof.id, status: 'SUBMITTED' },
        data: {
          status: 'VERIFIED',
          decidedById: user.id,
          decidedAt: new Date(),
          note: note ?? null,
          amountMinor,
        },
      });
      if (claimed.count === 0) throw conflict('The proof changed, reload');
      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: proof.invoiceId },
      });
      const allocations: Allocation[] = [];
      if (OPEN_STATUSES.includes(invoice.status)) {
        const amount = minBig(amountMinor, balanceOf(invoice));
        if (amount > 0n)
          allocations.push({ invoiceId: invoice.id, amountMinor: amount });
      }
      const created = await this.recorder.record(tx, {
        studentId: proof.studentId,
        branchId: proof.branchId,
        amountMinor,
        method: proof.method,
        reference: proof.reference,
        receivedOn,
        receivedById: user.id,
        allocations,
        proofId: proof.id,
      });
      await tx.paymentProof.update({
        where: { id: proof.id },
        data: { paymentId: created.id },
      });
      return created;
    });
    this.audit.stage({
      action: 'payment-proof.verify',
      entityType: 'PaymentProof',
      entityId: proof.id,
      schoolId: proof.schoolId,
      branchId: proof.branchId,
      before: { status: proof.status },
      after: {
        status: 'VERIFIED',
        claimedMinor: Number(proof.amountMinor),
        verifiedMinor: Number(amountMinor),
        paymentId: payment.id,
        receiptNo: payment.receiptNo,
        unallocatedMinor: Number(payment.unallocatedMinor),
        note: note ?? null,
      },
    });
    const student = await this.prisma.student.findUniqueOrThrow({
      where: { id: proof.studentId },
      select: { firstName: true, lastName: true },
    });
    await this.followup.afterRecord(
      user,
      payment,
      `${student.firstName} ${student.lastName}`,
    );
  }
  /**
   * Audit F-06: the same bank transfer must not be credited twice. A verified
   * proof or a live payment of the school with the same method and reference
   * needs the accountant's explicit confirmation.
   */
  private async assertNewReference(
    tx: Prisma.TransactionClient,
    proof: PaymentProof,
  ): Promise<void> {
    const reference = proof.reference?.trim();
    if (!reference) return;
    const same = { equals: reference, mode: 'insensitive' as const };
    const [payments, proofs] = await Promise.all([
      tx.payment.findMany({
        where: {
          schoolId: proof.schoolId,
          method: proof.method,
          status: { not: 'REVERSED' },
          reference: same,
        },
        select: { receiptNo: true },
        take: 5,
      }),
      tx.paymentProof.count({
        where: {
          schoolId: proof.schoolId,
          method: proof.method,
          status: 'VERIFIED',
          id: { not: proof.id },
          reference: same,
        },
      }),
    ]);
    if (payments.length > 0 || proofs > 0) {
      const receipts = payments.map((p) => p.receiptNo);
      throw conflict(
        `Reference ${reference} is already recorded${receipts.length ? ` (${receipts.join(', ')})` : ''}. Check the bank statement, and confirm only if this one transfer really covers both.`,
        { code: 'DUPLICATE_REFERENCE', receiptNos: receipts },
      );
    }
  }
}
