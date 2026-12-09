import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http, type Query } from "@/lib/http";
import { withRowFlash } from "@/lib/row-highlight";
import { useApiMutation } from "@/lib/use-api-mutation";
import { expenseKeys } from "./keys";
import type { Expense, ExpenseInput, ExpensePaymentInput, ExpenseUpdateInput } from "./types";

const INVALIDATE = [expenseKeys.all, ["dashboard"]];

export function useExpenses(params: Query, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.list(params),
    queryFn: () => http.get<Expense[]>("/expenses", params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCreateExpense() {
  return useApiMutation({
    mutationFn: withRowFlash(
      async (input: ExpenseInput) => (await http.post<Expense>("/expenses", input)).data,
      (expense) => expense.id,
    ),
    invalidate: INVALIDATE,
    success: "Expense saved as draft",
    toastError: false,
  });
}

/** DRAFT or REJECTED only; the saved expense is a DRAFT again. */
export function useUpdateExpense(id: string) {
  return useApiMutation({
    mutationFn: async (input: ExpenseUpdateInput) => (await http.patch<Expense>(`/expenses/${id}`, input)).data,
    invalidate: INVALIDATE,
    success: "Expense saved",
    toastError: false,
  });
}

/** DRAFT/REJECTED only: removed outright, or CANCELLED (returned) when it has approval history. */
export function useDeleteExpense(id: string) {
  return useApiMutation({
    mutationFn: async () => (await http.delete<Expense | null>(`/expenses/${id}`)).data,
    invalidate: INVALIDATE,
    success: (expense) => (expense ? "Expense cancelled" : "Expense deleted"),
    toastError: false,
  });
}

/** Approved bill with nothing paid → CANCELLED, with a reason. */
export function useCancelExpense(id: string) {
  return useApiMutation({
    mutationFn: async (reason: string) => (await http.post<Expense>(`/expenses/${id}/cancel`, { reason })).data,
    invalidate: [...INVALIDATE, ["approvals"]],
    success: "Expense cancelled",
    toastError: false,
  });
}

export function useSubmitExpense(id: string) {
  return useApiMutation({
    mutationFn: () => http.post<Expense>(`/expenses/${id}/submit`),
    invalidate: [...INVALIDATE, ["approvals"]],
    success: "Expense sent for approval",
  });
}

export function useRecordExpensePayment(id: string) {
  return useApiMutation({
    mutationFn: (input: ExpensePaymentInput) => http.post<Expense>(`/expenses/${id}/payments`, input),
    invalidate: INVALIDATE,
    success: "Payment recorded",
    toastError: false,
  });
}

/** Voids a recorded payment (approver, not the payer); the bill reopens. */
export function useVoidExpensePayment(id: string) {
  return useApiMutation({
    mutationFn: async ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      (await http.post<Expense>(`/expenses/${id}/payments/${paymentId}/void`, { reason })).data,
    invalidate: INVALIDATE,
    success: "Payment voided",
    toastError: false,
  });
}

/** Signed link for a stored file (phase 1: GET /files/:id/url, valid 5 minutes). */
export function useFileUrl(fileId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.fileUrl(fileId ?? ""),
    queryFn: async () => (await http.get<{ url: string }>(`/files/${fileId}/url`)).data.url,
    enabled: enabled && !!fileId,
    staleTime: 4 * 60 * 1000,
  });
}
