import type { PersonRef } from "@/features/people/types";

// phase4-contract §D. Money is integer minor units; fields marked optional may be absent on older payloads.

export type ExpenseStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
/** Archived vendors/categories keep their history but are hidden from pickers. */
export type CatalogStatus = "ACTIVE" | "ARCHIVED";
export type ExpensePaymentMethod = "CASH" | "BANK" | "CHEQUE";

export interface Vendor {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  ntn?: string | null;
  status?: CatalogStatus;
}

export interface VendorInput {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  ntn?: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  code?: string | null;
  schoolId?: string;
  status?: CatalogStatus;
}

export interface ExpenseCategoryInput {
  name: string;
  code?: string;
}

export interface ExpensePayment {
  id: string;
  amountMinor: number;
  method: ExpensePaymentMethod;
  reference?: string | null;
  paidOn: string;
  paidBy?: PersonRef | null;
  paidById?: string;
  /** Set when the payment was voided; it no longer counts towards the bill. */
  voidedAt?: string | null;
  voidReason?: string | null;
}

export interface Expense {
  id: string;
  branchId?: string;
  categoryId?: string;
  category?: ExpenseCategory | null;
  vendorId?: string | null;
  vendor?: Pick<Vendor, "id" | "name"> | null;
  title: string;
  amountMinor: number;
  paidMinor?: number;
  balanceMinor?: number;
  billDate: string;
  dueDate?: string | null;
  billFileId?: string | null;
  billFile?: { id: string; url?: string | null } | null;
  billUrl?: string | null;
  recurring?: { monthly: boolean; untilMonth?: string | null } | null;
  recurringMonthly?: boolean;
  recurringUntil?: string | null;
  purchaseOrderId?: string | null;
  /** Set on a monthly copy generated from a recurring template. */
  recurringParentId?: string | null;
  notes?: string | null;
  status: ExpenseStatus;
  approvalId?: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  payments?: ExpensePayment[];
  createdAt?: string;
}

export interface ExpenseInput {
  branchId: string;
  categoryId: string;
  vendorId?: string;
  title: string;
  amountMinor: number;
  billDate: string;
  dueDate?: string;
  billFileId?: string;
  recurring?: { monthly: true; untilMonth?: string };
  notes?: string;
}

export interface ExpensePaymentInput {
  amountMinor: number;
  method: ExpensePaymentMethod;
  reference?: string;
  paidOn: string;
  /** One per dialog: a retried submit can never pay twice. */
  clientRequestId?: string;
}

/** PATCH body of a DRAFT/REJECTED expense: `null` clears the vendor, due date, bill copy or monthly repeat. */
export type ExpenseUpdateInput = Omit<ExpenseInput, "branchId" | "vendorId" | "dueDate" | "billFileId" | "recurring" | "notes"> & {
  vendorId: string | null;
  dueDate: string | null;
  billFileId: string | null;
  recurring: { monthly: true; untilMonth?: string } | null;
  notes: string;
};
