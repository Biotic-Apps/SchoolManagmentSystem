import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http, type Query } from "@/lib/http";
import { withRowFlash } from "@/lib/row-highlight";
import { useApiMutation } from "@/lib/use-api-mutation";
import { accountKeys } from "./keys";
import type { Income, IncomeInput, IncomeUpdateInput } from "./types";

const INVALIDATE = [accountKeys.all, ["dashboard"]];

export function useIncomeList(params: Query, enabled = true) {
  return useQuery({
    queryKey: accountKeys.income(params),
    queryFn: () => http.get<Income[]>("/income", params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCreateIncome() {
  return useApiMutation({
    mutationFn: withRowFlash(
      async (input: IncomeInput) => (await http.post<Income>("/income", input)).data,
      (income) => income.id,
    ),
    invalidate: INVALIDATE,
    success: "Income recorded",
    toastError: false,
  });
}

/** Needs a reason; the before/after values go to the audit log. */
export function useUpdateIncome(id: string) {
  return useApiMutation({
    mutationFn: async (input: IncomeUpdateInput) => (await http.patch<Income>(`/income/${id}`, input)).data,
    invalidate: INVALIDATE,
    success: "Income updated",
    toastError: false,
  });
}

/** Removes the record; the reason and the deleted values stay in the audit log. */
export function useDeleteIncome() {
  return useApiMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => http.delete(`/income/${id}`, { reason }),
    invalidate: INVALIDATE,
    success: "Income deleted",
    toastError: false,
  });
}
