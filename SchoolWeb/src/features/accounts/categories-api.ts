import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { useApiMutation } from "@/lib/use-api-mutation";
import { accountKeys } from "./keys";
import type { IncomeCategory, IncomeCategoryInput } from "./types";

/** Pickers get active categories only; the Categories tab can ask for archived ones too. */
export function useIncomeCategories(schoolId: string | null, includeArchived = false) {
  return useQuery({
    queryKey: accountKeys.incomeCategories(schoolId, includeArchived),
    queryFn: async () =>
      (
        await http.get<IncomeCategory[]>("/income-categories", {
          schoolId,
          includeArchived: includeArchived || undefined,
        })
      ).data,
    enabled: !!schoolId,
  });
}

/** The create carries `schoolId` in the body (CreateIncomeCategoryDto); the list filters by query. */
export function useCreateIncomeCategory(schoolId: string | null) {
  return useApiMutation({
    mutationFn: async (input: IncomeCategoryInput) =>
      (await http.post<IncomeCategory>("/income-categories", { ...input, schoolId: schoolId ?? undefined })).data,
    invalidate: [accountKeys.all],
    success: (category) => `${category.name} added`,
    toastError: false,
  });
}

export function useUpdateIncomeCategory() {
  return useApiMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) =>
      (await http.patch<IncomeCategory>(`/income-categories/${id}`, { name })).data,
    invalidate: [accountKeys.all],
    success: (category) => `${category.name} saved`,
    toastError: false,
  });
}

/** Archive hides the category from pickers (recorded income keeps it); restore brings it back. */
export function useSetIncomeCategoryStatus() {
  return useApiMutation({
    mutationFn: async ({ id, to }: { id: string; to: "ACTIVE" | "ARCHIVED" }) =>
      (await http.post<IncomeCategory>(`/income-categories/${id}/${to === "ARCHIVED" ? "archive" : "restore"}`)).data,
    invalidate: [accountKeys.all],
    success: (category) => `${category.name} ${category.status === "ARCHIVED" ? "archived" : "restored"}`,
  });
}
