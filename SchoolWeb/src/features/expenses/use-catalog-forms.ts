import { useServerForm } from "@/lib/use-server-form";
import { useCreateExpenseCategory, useUpdateExpenseCategory } from "./categories-api";
import {
  categoryDefaults,
  categorySchema,
  categoryValues,
  toCategoryInput,
  toVendorInput,
  toVendorUpdate,
  vendorDefaults,
  vendorSchema,
  vendorValues,
} from "./catalog-schemas";
import type { ExpenseCategory, Vendor } from "./types";
import { useCreateVendor, useUpdateVendor } from "./vendors-api";

/** Adds a vendor, or edits `vendor` when given. */
export function useVendorForm(schoolId: string | null, onDone: () => void, vendor?: Vendor) {
  const create = useCreateVendor(schoolId);
  const update = useUpdateVendor();
  return useServerForm({
    schema: vendorSchema,
    defaultValues: vendor ? vendorValues(vendor) : vendorDefaults,
    onSubmit: (values) =>
      vendor
        ? update.mutateAsync({ id: vendor.id, input: toVendorUpdate(values) })
        : create.mutateAsync(toVendorInput(values)),
    onSuccess: onDone,
    conflictField: "name",
  });
}

/** Adds a category, or renames `category` when given (its code is fixed). */
export function useCategoryForm(schoolId: string | null, onDone: () => void, category?: ExpenseCategory) {
  const create = useCreateExpenseCategory(schoolId);
  const update = useUpdateExpenseCategory();
  return useServerForm({
    schema: categorySchema,
    defaultValues: category ? categoryValues(category) : categoryDefaults,
    onSubmit: (values) =>
      category
        ? update.mutateAsync({ id: category.id, name: values.name.trim() })
        : create.mutateAsync(toCategoryInput(values)),
    onSuccess: onDone,
    conflictField: category ? "name" : "code",
  });
}
