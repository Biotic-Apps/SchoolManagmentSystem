import { useWatch } from "react-hook-form";
import { useServerForm } from "@/lib/use-server-form";
import { expenseDefaults, expenseSchema, expenseValues, toExpenseInput, toExpenseUpdate } from "./expense-schemas";
import { useCreateExpense, useUpdateExpense } from "./expenses-api";
import type { Expense } from "./types";

/** Adds a draft, or edits `editing` (DRAFT/REJECTED) when given. */
export function useExpenseForm(branchId: string, onSaved: (expense: Expense) => void, editing?: Expense) {
  const create = useCreateExpense();
  const update = useUpdateExpense(editing?.id ?? "");
  const { form, submit, submitting, formError } = useServerForm({
    schema: expenseSchema,
    defaultValues: editing ? expenseValues(editing) : expenseDefaults(),
    onSubmit: (values) =>
      editing ? update.mutateAsync(toExpenseUpdate(values)) : create.mutateAsync(toExpenseInput(branchId, values)),
    onSuccess: onSaved,
  });
  const recurring = useWatch({ control: form.control, name: "recurringMonthly" });

  return { form, submit, submitting, formError, recurring };
}
