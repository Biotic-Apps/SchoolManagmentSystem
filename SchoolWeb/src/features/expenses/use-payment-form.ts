import { useState } from "react";
import { hasErrorCode } from "@/lib/api-error";
import { errorMessage } from "@/lib/error-messages";
import { useServerForm } from "@/lib/use-server-form";
import { paymentDefaults, paymentSchema, toPaymentInput } from "./expense-schemas";
import { useRecordExpensePayment } from "./expenses-api";

/** Partial payments allowed; the amount starts at the outstanding balance. */
export function usePaymentForm(expenseId: string, balanceMinor: number, onDone: () => void) {
  const record = useRecordExpensePayment(expenseId);
  // One id per dialog, so a retried or double-clicked submit can never pay twice.
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const server = useServerForm({
    schema: paymentSchema(balanceMinor),
    defaultValues: paymentDefaults(balanceMinor),
    onSubmit: async (values) => {
      try {
        return await record.mutateAsync(toPaymentInput(values, clientRequestId));
      } catch (error) {
        // The branch's books are closed for that date.
        if (hasErrorCode(error, "RECORD_LOCKED")) server.form.setError("paidOn", { message: errorMessage(error) });
        throw error;
      }
    },
    onSuccess: onDone,
  });
  return server;
}
