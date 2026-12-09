import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { useApiMutation } from "@/lib/use-api-mutation";

/** Branch finance rules: books closed up to a date, advance a counter payment may create. */
export interface FinanceSettings {
  branchId: string;
  /** Last closed day (inclusive); nothing dated on or before it can be added, changed or reversed. */
  booksClosedUntil: string | null;
  maxAdvanceMinor: number;
}

export interface FinanceSettingsInput {
  branchId: string;
  booksClosedUntil?: string | null;
  maxAdvanceMinor?: number;
}

const key = (branchId: string | null) => ["fees", "finance-settings", branchId] as const;

export function useFinanceSettings(branchId: string | null) {
  return useQuery({
    queryKey: key(branchId),
    queryFn: async () => (await http.get<FinanceSettings>("/finance/settings", { branchId })).data,
    enabled: !!branchId,
  });
}

export function useUpdateFinanceSettings() {
  return useApiMutation({
    mutationFn: async (input: FinanceSettingsInput) => (await http.put<FinanceSettings>("/finance/settings", input)).data,
    invalidate: [["fees", "finance-settings"]],
    success: "Finance settings saved",
    toastError: false,
  });
}
