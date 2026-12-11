import { formatMoney } from "@/lib/format";
import { toMinor } from "@/lib/money";
import { useServerForm } from "@/lib/use-server-form";
import { refundDefaults, refundSchema, toRefundInput, type RefundFormValues } from "./payment-schemas";
import { useRequestRefund } from "./payments-api";
import type { Payment } from "./types";

/** Refund request against one payment; it waits for approval (REFUND). */
export function useRefundForm(payment: Payment, onDone: () => void) {
  const refund = useRequestRefund();
  // Only unused advance credit can be refunded; money that settled invoices needs a reversal.
  const maxMinor = payment.refundableMinor ?? payment.amountMinor;
  const { form, submit, submitting, formError } = useServerForm<RefundFormValues>({
    schema: refundSchema.refine((values) => (toMinor(values.amount) ?? 0) <= maxMinor, {
      path: ["amount"],
      message:
        maxMinor > 0
          ? `At most ${formatMoney(maxMinor, payment.currency)} of this payment can be refunded`
          : "Nothing on this payment can be refunded",
    }),
    defaultValues: refundDefaults,
    onSubmit: (values) => refund.mutateAsync(toRefundInput(payment.id, values)),
    onSuccess: onDone,
  });
  return { form, submit, submitting, formError, maxMinor };
}
