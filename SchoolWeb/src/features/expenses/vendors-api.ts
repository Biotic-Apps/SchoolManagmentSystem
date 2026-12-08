import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http, type Query } from "@/lib/http";
import { withRowFlash } from "@/lib/row-highlight";
import { useApiMutation } from "@/lib/use-api-mutation";
import { expenseKeys } from "./keys";
import type { CatalogStatus, Vendor, VendorInput } from "./types";

export function useVendors(params: Query = {}, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.vendors(params),
    queryFn: () => http.get<Vendor[]>("/vendors", params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** A global admin names the school; scoped users may leave it out. */
export function useCreateVendor(schoolId: string | null = null) {
  return useApiMutation({
    mutationFn: withRowFlash(
      async (input: VendorInput) => (await http.post<Vendor>("/vendors", schoolId ? { ...input, schoolId } : input)).data,
      (vendor) => vendor.id,
    ),
    invalidate: [expenseKeys.all],
    success: (vendor) => `${vendor.name} added`,
    toastError: false,
  });
}

/** Details only; an empty string clears an optional field. */
export function useUpdateVendor() {
  return useApiMutation({
    mutationFn: async ({ id, input }: { id: string; input: VendorInput }) =>
      (await http.patch<Vendor>(`/vendors/${id}`, input)).data,
    invalidate: [expenseKeys.all],
    success: (vendor) => `${vendor.name} saved`,
    toastError: false,
  });
}

/** Archive hides the vendor from pickers (its bills keep it); restore brings it back. */
export function useSetVendorStatus() {
  return useApiMutation({
    mutationFn: async ({ id, to }: { id: string; to: CatalogStatus }) =>
      (await http.post<Vendor>(`/vendors/${id}/${to === "ARCHIVED" ? "archive" : "restore"}`)).data,
    invalidate: [expenseKeys.all],
    success: (vendor) => `${vendor.name} ${vendor.status === "ARCHIVED" ? "archived" : "restored"}`,
  });
}
