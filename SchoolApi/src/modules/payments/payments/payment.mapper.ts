import type { Prisma } from '../../../generated/prisma/client';
import { formatDate } from '../../../core/common/dates';
import { refundableMinor } from '../refunds/refundable';
import type { PaymentDto } from './dto/payment.dto';

export const PAYMENT_INCLUDE = {
  student: { select: { firstName: true, lastName: true, admissionNo: true } },
  allocations: {
    include: { invoice: { select: { invoiceNo: true } } },
    orderBy: { createdAt: 'asc' },
  },
  // Rejected refunds change nothing; pending ones are promised, approved ones paid out.
  refunds: {
    where: { status: { in: ['PENDING', 'APPROVED'] } },
    select: { amountMinor: true, status: true },
  },
} satisfies Prisma.PaymentInclude;

export type PaymentRow = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_INCLUDE;
}>;

/** Refund totals of one payment: paid out, and what a new request may still take. */
export function refundFigures(
  unallocatedMinor: bigint,
  refunds: readonly { amountMinor: bigint; status: string }[],
): { refundedMinor: number; refundableMinor: number } {
  const sum = (status: string) =>
    refunds
      .filter((r) => r.status === status)
      .reduce((total, r) => total + r.amountMinor, 0n);
  return {
    refundedMinor: Number(sum('APPROVED')),
    refundableMinor: Number(refundableMinor(unallocatedMinor, sum('PENDING'))),
  };
}

export function toPaymentDto(
  row: PaymentRow,
  names: ReadonlyMap<string, string>,
): PaymentDto {
  return {
    id: row.id,
    receiptNo: row.receiptNo,
    student: {
      id: row.studentId,
      name: `${row.student.firstName} ${row.student.lastName}`,
      admissionNo: row.student.admissionNo,
    },
    amountMinor: Number(row.amountMinor),
    unallocatedMinor: Number(row.unallocatedMinor),
    ...refundFigures(row.unallocatedMinor, row.refunds),
    method: row.method,
    reference: row.reference,
    receivedOn: formatDate(row.receivedOn),
    receivedBy: {
      id: row.receivedById,
      name: names.get(row.receivedById) ?? '',
    },
    status: row.status,
    reversalReason: row.reversalReason,
    reversedAt: row.reversedAt?.toISOString() ?? null,
    gateway: row.gateway,
    proofId: row.proofId,
    allocations: row.allocations.map((a) => ({
      invoiceId: a.invoiceId,
      invoiceNo: a.invoice.invoiceNo,
      amountMinor: Number(a.amountMinor),
      reversed: a.reversed,
    })),
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
  };
}
