export interface IncomeCategory {
  id: string;
  name: string;
  code?: string | null;
  schoolId?: string;
  status?: "ACTIVE" | "ARCHIVED";
}

export interface IncomeCategoryInput {
  name: string;
  code?: string;
}

export interface Income {
  id: string;
  branchId?: string;
  categoryId?: string;
  category?: IncomeCategory | null;
  title: string;
  description?: string | null;
  amountMinor: number;
  currency?: string;
  receivedOn: string;
  receiptFileId?: string | null;
  receiptUrl?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface IncomeInput {
  branchId: string;
  categoryId: string;
  title: string;
  description?: string;
  amountMinor: number;
  receivedOn: string;
  receiptFileId?: string;
  notes?: string;
}

export interface ProfitLossRow {
  section: string;
  item: string;
  amount: number;
}

export interface ProfitLossReport {
  title: string;
  rows: ProfitLossRow[];
  columns: { key: string; header: string; kind?: string }[];
}

/** PATCH body: the change and why (audit log). Empty optional strings clear the field. */
export type IncomeUpdateInput = Omit<IncomeInput, "branchId" | "receiptFileId"> & {
  receiptFileId?: string;
  reason: string;
};
