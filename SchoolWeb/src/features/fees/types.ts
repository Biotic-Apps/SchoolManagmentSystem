import type { PersonRef } from "@/features/people/types";

// phase4-contract §B. Money is always integer minor units.

export type FeeHeadKind = "RECURRING" | "ONE_TIME";
export type FeeFrequency = "MONTHLY" | "QUARTERLY" | "TERM" | "YEARLY" | "ONCE";
export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
export type PaymentMethod = "CASH" | "BANK" | "CHEQUE" | "ONLINE";
export type ProofMethod = "BANK" | "WALLET" | "OTHER";
export type ProofStatus = "SUBMITTED" | "VERIFIED" | "REJECTED";
export type ConcessionType = "PERCENT" | "FIXED";

export interface FeeHead {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  kind: FeeHeadKind;
  refundable: boolean;
  /** Billed automatically (activities, store); never editable or used in plans. */
  system?: boolean;
  status?: "ACTIVE" | "ARCHIVED";
}

/** GET /fee-plans item: the API sends the head as `feeHead { id, name }` (no `feeHeadId`). */
export interface FeePlanItem {
  id?: string;
  feeHead: PersonRef;
  amountMinor: number;
  frequency: FeeFrequency;
  dueDay: number;
}

export interface FeePlan {
  id: string;
  branchId: string;
  sessionId: string;
  classId: string;
  className?: string;
  name: string;
  status: string;
  items: FeePlanItem[];
  lateFee: { amountMinor: number; afterDays: number } | null;
  approvalId?: string | null;
  /** Four-eyes: neither may approve the draft. */
  createdById?: string;
  updatedById?: string | null;
}

export interface FeePlanInput {
  branchId: string;
  sessionId: string;
  classId: string;
  name: string;
  items: { feeHeadId: string; amountMinor: number; frequency: FeeFrequency; dueDay: number }[];
  lateFee: { amountMinor: number; afterDays: number } | null;
}

export interface InvoiceStudent {
  id: string;
  name: string;
  admissionNo: string;
  className: string | null;
  sectionName: string | null;
}

export interface InvoiceLine {
  id: string;
  feeHead: PersonRef;
  description: string;
  amountMinor: number;
}

export interface InvoicePayment {
  paymentId: string;
  receiptNo: string;
  amountMinor: number;
  paidOn: string;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  student: InvoiceStudent;
  period: string | null;
  issueDate: string | null;
  dueDate: string;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  concessionMinor: number;
  siblingDiscountMinor: number;
  lateFeeMinor: number;
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  payments: InvoicePayment[];
  currency: string;
  /** Set while a cancellation request awaits approval (cleared when rejected or returned). */
  cancelApprovalId?: string | null;
  cancelReason?: string | null;
}

/** A cancellation was requested and is still waiting for a decision. */
export function hasPendingCancellation(invoice: Pick<Invoice, "status" | "cancelApprovalId">): boolean {
  return invoice.status !== "CANCELLED" && !!invoice.cancelApprovalId;
}

export interface Payment {
  id: string;
  receiptNo: string;
  student: InvoiceStudent | PersonRef;
  amountMinor: number;
  method: PaymentMethod;
  reference: string | null;
  receivedOn: string;
  status: string;
  /** Cashier who recorded the payment (API `receivedBy`). */
  receivedBy?: PersonRef | null;
  allocations?: { invoiceId: string; invoiceNo?: string; amountMinor: number }[];
  /** Advance credit still on this payment (API `unallocatedMinor`). */
  unallocatedMinor?: number;
  /** Paid back through approved refunds. */
  refundedMinor?: number;
  /** What a new refund request may take: advance credit not already promised to a pending refund. */
  refundableMinor?: number;
  receiptUrl?: string | null;
  currency?: string;
}

export interface PaymentProof {
  id: string;
  invoiceId: string;
  invoiceNo?: string;
  student?: PersonRef;
  amountMinor: number;
  paidOn: string;
  method: ProofMethod;
  reference: string;
  file?: { id: string; url: string; mime: string; name?: string } | null;
  fileUrl?: string | null;
  status: ProofStatus;
  rejectReason?: string | null;
  submittedBy?: PersonRef | null;
  createdAt?: string;
}

export interface Concession {
  id: string;
  student: PersonRef;
  feeHead: PersonRef | null;
  type: ConcessionType;
  value: number;
  from: string;
  to: string | null;
  reason: string;
  status: string;
  approvalId?: string | null;
}

export interface LedgerEntry {
  id: string;
  date: string;
  kind: string;
  description: string;
  reference?: string | null;
  debitMinor: number;
  creditMinor: number;
  balanceMinor: number;
}

export interface FeeSummary {
  totalDueMinor: number;
  overdueMinor: number;
  advanceMinor: number;
  lastPayment: { amountMinor: number; paidOn: string; receiptNo?: string } | null;
  nextDue: { invoiceId?: string; invoiceNo?: string; dueDate: string; balanceMinor: number } | null;
  /** False when the branch has no online gateway (fees.onlineGateway = NONE). */
  onlineGatewayEnabled?: boolean;
  /** The branch's gateway key: NONE, MANUAL, JAZZCASH or EASYPAISA. */
  onlineGateway?: string;
}

/** GET /dues */
export interface DueRow {
  student: InvoiceStudent;
  balanceMinor: number;
  overdueMinor?: number;
  oldestOverdueDays?: number;
  aging: { d0_30: number; d31_60: number; d61_90: number; d90plus: number };
}

/** GET /refunds (RefundDto). Approved refunds are money paid back out. */
export interface Refund {
  id: string;
  paymentId: string;
  receiptNo: string;
  student: { id: string; name: string; admissionNo: string };
  amountMinor: number;
  method: PaymentMethod;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  approvalId: string | null;
  requestedBy: PersonRef;
  decidedAt: string | null;
  currency: string;
  createdAt: string;
}

export interface DailyCollection {
  branchId: string;
  date: string;
  /** Received on the day, before refunds. */
  totalMinor: number;
  /** Refunds approved (paid back) on the day. */
  refundedMinor?: number;
  refundedCount?: number;
  cashRefundedMinor?: number;
  /** totalMinor − refundedMinor. */
  netMinor?: number;
  /** Cash received − cash refunds: what the closing count is checked against. */
  expectedCashMinor?: number;
  refunds?: Refund[];
  byMethod: { method: PaymentMethod; amountMinor: number; count?: number }[];
  byCashier: { cashier: PersonRef; amountMinor: number; count?: number }[];
  payments: Payment[];
  /** The stored closing; null while the day is open. */
  closed: { cashExpectedMinor?: number; cashCountedMinor: number; differenceMinor: number; note: string | null; closedBy?: PersonRef; closedAt?: string } | null;
}

export interface SiblingDiscount {
  id: string;
  schoolId: string;
  childIndex: number;
  percentOff: number;
  createdAt: string;
}

export interface FinanceDashboard {
  billedMinor: number;
  /** Received minus refunds paid (audit F-14). */
  collectedMinor: number;
  collectedGrossMinor?: number;
  refundedMinor?: number;
  outstandingMinor: number;
  overdueMinor: number;
  collectionRate: number;
  expensesMinor: number;
  payrollMinor: number;
  todayCollectedMinor: number;
}
