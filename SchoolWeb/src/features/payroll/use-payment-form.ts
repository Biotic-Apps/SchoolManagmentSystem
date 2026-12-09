import { useState } from "react";
import { todayIso } from "@/lib/dates";
import { toMoneyText } from "@/lib/money";
import { useServerForm } from "@/lib/use-server-form";
import { useRecordPayrollPayment } from "./runs-api";
import { paymentSchema, toPaymentInput } from "./schemas";
import type { PayrollLine } from "./types";

/** Salary payment for one line; the amount defaults to the outstanding balance. */
export function usePaymentForm(runId: string, line: PayrollLine, onDone: () => void) {
  // One id per dialog, so a retried or double-clicked submit pays once (audit F-04).
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const record = useRecordPayrollPayment(runId);
  return useServerForm({
    schema: paymentSchema,
    defaultValues: { amount: toMoneyText(Math.max(line.balanceMinor, 0)), method: "", reference: "", paidOn: todayIso() },
    onSubmit: (values) => record.mutateAsync(toPaymentInput(line.staffId, values, clientRequestId)),
    onSuccess: onDone,
  });
}
