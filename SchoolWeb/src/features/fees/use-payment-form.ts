import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import { ApiError, hasErrorCode } from "@/lib/api-error";
import { errorMessage } from "@/lib/error-messages";
import { toMinor, toMoneyText } from "@/lib/money";
import { useServerForm } from "@/lib/use-server-form";
import { useFinanceSettings } from "./finance-settings-api";
import { allocateOldestFirst, orderForAllocation } from "./payment-allocation";
import { manualTotal, paymentDefaults, paymentSchema, toPaymentInput, type PaymentFormValues } from "./payment-schemas";
import { useOpenInvoices, useRecordPayment } from "./payments-api";
import type { Payment } from "./types";

interface PaymentFormOptions {
  studentId?: string;
  invoiceId?: string;
  /** The branch being worked in, for its advance limit; unknown = confirm any advance. */
  branchId?: string | null;
}

/** The API refused the advance (ADVANCE_NOT_CONFIRMED) for this student and amount. */
interface RefusedAdvance {
  studentId: string;
  amount: string;
  advanceMinor: number;
}

/** Record a counter payment: live allocation preview (oldest due first) or manual split. */
export function usePaymentForm({ studentId: fixedStudentId, invoiceId, branchId = null }: PaymentFormOptions) {
  // One id per dialog, so a retried submit can never create a second payment.
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const [recorded, setRecorded] = useState<Payment | null>(null);
  const [refused, setRefused] = useState<RefusedAdvance | null>(null);
  const record = useRecordPayment();
  // Advance up to the branch limit needs no confirmation (same rule as the API);
  // without the settings every advance is confirmed.
  const maxAdvanceMinor = useFinanceSettings(branchId).data?.maxAdvanceMinor ?? null;
  const needsConfirm = (advanceMinor: number) =>
    advanceMinor > 0 && (maxAdvanceMinor === null || advanceMinor > maxAdvanceMinor);

  const { form, submit, submitting, formError } = useServerForm<PaymentFormValues, Payment | null>({
    schema: paymentSchema,
    defaultValues: paymentDefaults(fixedStudentId),
    onSubmit: async (values) => {
      const overBalance = values.manual ? firstOverBalance(values) : -1;
      if (overBalance >= 0) {
        form.setError(`allocations.${overBalance}.amount`, { message: "More than this invoice's balance" });
        return null;
      }
      // The allocation (and so the advance) is only known once the open invoices are in.
      if (invoicesQuery.isLoading) {
        form.setError("amount", { message: "Open invoices are still loading. Try again in a moment." });
        return null;
      }
      // An amount above the open balance becomes advance credit: above the branch limit the
      // cashier confirms it, so a typo (an extra zero) can't silently become a big credit (audit F-05).
      // Without the invoices the API decides, and a refusal shows the same confirmation.
      if (invoicesQuery.isSuccess && needsConfirm(advanceOf(values)) && !values.allowAdvance) {
        form.setError("allowAdvance", { message: ADVANCE_MESSAGE });
        return null;
      }
      try {
        return await record.mutateAsync(toPaymentInput(values, clientRequestId, allocationsFor(values)));
      } catch (error) {
        const refusedAdvance = advanceRefused(error);
        if (refusedAdvance !== null) {
          // Details without the amount: the whole payment is what would become advance.
          const advanceMinor = refusedAdvance || (toMinor(values.amount) ?? 0);
          setRefused({ studentId: values.studentId, amount: values.amount, advanceMinor });
          form.setError("allowAdvance", { message: errorMessage(error) });
          return null;
        }
        // DAY_CLOSED: cash day closed; RECORD_LOCKED: the branch's books are closed for that date.
        if (!hasErrorCode(error, "DAY_CLOSED") && !hasErrorCode(error, "RECORD_LOCKED")) throw error;
        form.setError("receivedOn", { message: errorMessage(error) });
        return null;
      }
    },
    onSuccess: (payment) => payment && setRecorded(payment),
  });

  const [studentId, amount, method, manual, allocations] = useWatch({
    control: form.control,
    name: ["studentId", "amount", "method", "manual", "allocations"],
  });
  const invoicesQuery = useOpenInvoices(studentId || null);
  const invoices = orderForAllocation(invoicesQuery.data ?? [], invoiceId);
  const amountMinor = toMinor(amount) ?? 0;
  const preview = allocateOldestFirst(invoices, amountMinor, invoiceId);
  const manualMinor = manualTotal(allocations);
  const advanceMinor = Math.max(0, amountMinor - (manual ? manualMinor : preview.allocatedMinor));
  // What the cashier must confirm as advance: the API's refusal for this exact amount,
  // else the preview's advance when it is above the branch limit.
  const refusedMinor = refused && refused.studentId === studentId && refused.amount === amount ? refused.advanceMinor : null;
  const confirmAdvanceMinor = refusedMinor ?? (invoicesQuery.isSuccess && needsConfirm(advanceMinor) ? advanceMinor : 0);

  // A different student has different invoices: start the split again.
  useEffect(() => {
    form.setValue("manual", false);
    form.setValue("allocations", []);
  }, [studentId, form]);

  function firstOverBalance(values: PaymentFormValues): number {
    return values.allocations.findIndex((row) => {
      const invoice = invoices.find((item) => item.id === row.invoiceId);
      return !!invoice && (toMinor(row.amount) ?? 0) > invoice.balanceMinor;
    });
  }

  function advanceOf(values: PaymentFormValues): number {
    const amountMinorValue = toMinor(values.amount) ?? 0;
    const allocated = values.manual ? manualTotal(values.allocations) : preview.allocatedMinor;
    return Math.max(0, amountMinorValue - allocated);
  }

  function allocationsFor(values: PaymentFormValues) {
    if (values.manual) {
      return values.allocations.map((row) => ({ invoiceId: row.invoiceId, amountMinor: toMinor(row.amount) ?? 0 }));
    }
    // Without the open invoices the API allocates oldest due first.
    if (!invoiceId || !invoicesQuery.isSuccess) return undefined;
    return preview.rows.map((row) => ({ invoiceId: row.invoice.id, amountMinor: row.allocatedMinor }));
  }

  const setManual = (next: boolean) => {
    form.setValue("manual", next);
    form.setValue(
      "allocations",
      next ? preview.rows.map((row) => ({ invoiceId: row.invoice.id, amount: toMoneyText(row.allocatedMinor || null) })) : [],
    );
  };

  return {
    form,
    submit,
    submitting,
    formError,
    recorded,
    method,
    manual,
    setManual,
    invoices,
    invoicesQuery,
    preview,
    amountMinor,
    allocatedMinor: manual ? manualMinor : preview.allocatedMinor,
    advanceMinor,
    confirmAdvanceMinor,
    hasStudent: !!studentId,
    /** Submitting waits for the open invoices, so the advance check sees the real allocation. */
    invoicesLoading: invoicesQuery.isLoading,
  };
}

export type PaymentForm = ReturnType<typeof usePaymentForm>;

const ADVANCE_MESSAGE = "Confirm the extra amount as advance credit, or correct the amount";

/** The advance (minor units) the API wants confirmed, or null when the error is something else. */
function advanceRefused(error: unknown): number | null {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_FAILED") return null;
  const details = error.details as { code?: string; advanceMinor?: unknown } | undefined;
  if (details?.code !== "ADVANCE_NOT_CONFIRMED") return null;
  return typeof details.advanceMinor === "number" && details.advanceMinor > 0 ? details.advanceMinor : 0;
}
