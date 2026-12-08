import { useServerForm } from "@/lib/use-server-form";
import { incomeDefaults, incomeEditSchema, incomeSchema, incomeValues, toIncomeInput, toIncomeUpdate } from "./income-schemas";
import { useCreateIncome, useUpdateIncome } from "./income-api";
import type { Income } from "./types";

/** Records income, or edits `editing` (with a reason) when given. */
export function useIncomeForm(branchId: string, onSaved: (income: Income) => void, editing?: Income) {
  const create = useCreateIncome();
  const update = useUpdateIncome(editing?.id ?? "");
  const { form, submit, submitting, formError } = useServerForm({
    // The edit schema only adds a required `reason`.
    schema: (editing ? incomeEditSchema : incomeSchema) as typeof incomeEditSchema,
    defaultValues: editing ? incomeValues(editing) : { ...incomeDefaults(), reason: "" },
    onSubmit: (values) =>
      editing ? update.mutateAsync(toIncomeUpdate(values)) : create.mutateAsync(toIncomeInput(branchId, values)),
    onSuccess: onSaved,
  });

  return { form, submit, submitting, formError };
}
