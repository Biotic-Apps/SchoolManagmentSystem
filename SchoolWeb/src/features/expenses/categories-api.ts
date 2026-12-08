import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { useApiMutation } from "@/lib/use-api-mutation";
import { expenseKeys } from "./keys";
import type { CatalogStatus, ExpenseCategory, ExpenseCategoryInput } from "./types";

/** Pickers get active categories only; the Categories tab can ask for archived ones too. */
export function useExpenseCategories(schoolId: string | null, includeArchived = false) {
  return useQuery({
    queryKey: expenseKeys.categories(schoolId, includeArchived),
    queryFn: async () =>
      (
        await http.get<ExpenseCategory[]>("/expense-categories", {
          schoolId,
          includeArchived: includeArchived || undefined,
        })
      ).data,
    enabled: !!schoolId,
  });
}

/** The create carries `schoolId` in the body (CreateExpenseCategoryDto); the list filters by query. */
export function useCreateExpenseCategory(schoolId: string | null) {
  return useApiMutation({
    mutationFn: async (input: ExpenseCategoryInput) =>
      (await http.post<ExpenseCategory>("/expense-categories", { ...input, schoolId: schoolId ?? undefined })).data,
    invalidate: [expenseKeys.all],
    success: (category) => `${category.name} added`,
    toastError: false,
  });
}

/** Only the name changes; the code stays (purchase-order bills refer to it). */
export function useUpdateExpenseCategory() {
  return useApiMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) =>
      (await http.patch<ExpenseCategory>(`/expense-categories/${id}`, { name })).data,
    invalidate: [expenseKeys.all],
    success: (category) => `${category.name} saved`,
    toastError: false,
  });
}

export function useSetExpenseCategoryStatus() {
  return useApiMutation({
    mutationFn: async ({ id, to }: { id: string; to: CatalogStatus }) =>
      (await http.post<ExpenseCategory>(`/expense-categories/${id}/${to === "ARCHIVED" ? "archive" : "restore"}`))
        .data,
    invalidate: [expenseKeys.all],
    success: (category) => `${category.name} ${category.status === "ARCHIVED" ? "archived" : "restored"}`,
  });
}
