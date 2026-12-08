import { useServerForm } from "@/lib/use-server-form";
import { useCreateIncomeCategory, useUpdateIncomeCategory } from "./categories-api";
import {
  incomeCategoryDefaults,
  incomeCategorySchema,
  incomeCategoryValues,
  toIncomeCategoryInput,
} from "./income-schemas";
import type { IncomeCategory } from "./types";

/** Adds a category, or renames `category` when given (its code is fixed). */
export function useIncomeCategoryForm(schoolId: string | null, onDone: () => void, category?: IncomeCategory) {
  const create = useCreateIncomeCategory(schoolId);
  const update = useUpdateIncomeCategory();
  return useServerForm({
    schema: incomeCategorySchema,
    defaultValues: category ? incomeCategoryValues(category) : incomeCategoryDefaults,
    onSubmit: (values) =>
      category
        ? update.mutateAsync({ id: category.id, name: values.name.trim() })
        : create.mutateAsync(toIncomeCategoryInput(values)),
    onSuccess: onDone,
    conflictField: category ? "name" : "code",
  });
}
