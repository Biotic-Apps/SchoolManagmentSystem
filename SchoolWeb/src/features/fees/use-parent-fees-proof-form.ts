import { useState } from "react";
import { useWatch } from "react-hook-form";
import type { Option } from "@/components/shared/OptionSelect";
import { ApiError } from "@/lib/api-error";
import { formatDate, formatMoney } from "@/lib/format";
import { useServerForm } from "@/lib/use-server-form";
import { toProofInput, uploadProofDefaults, uploadProofSchema, type UploadProofValues } from "./proof-schemas";
import { useSubmitProof } from "./proofs-api";
import type { Invoice } from "./types";

/** 403 or a "...DISABLED" code means the school has proof upload switched off. */
function isUploadOff(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.code.endsWith("DISABLED"));
}

/**
 * Parent uploads a bank / wallet payment proof for one open invoice.
 * `pendingInvoiceIds`: invoices whose earlier proof still awaits review; the API refuses a second
 * one (409), so they are shown as unavailable before the parent fills the form.
 */
export function useParentFeesProofForm(
  invoices: Invoice[],
  invoiceId: string | undefined,
  pendingInvoiceIds: ReadonlySet<string>,
  onDone: () => void,
) {
  const [uploadOff, setUploadOff] = useState(false);
  const submitProof = useSubmitProof();

  const { form, submit, submitting, formError } = useServerForm<UploadProofValues, boolean>({
    schema: uploadProofSchema,
    defaultValues: uploadProofDefaults(invoiceId),
    onSubmit: async (values) => {
      // The API refuses more than the balance; say so on the field before sending (live QA).
      const invoice = invoices.find((item) => item.id === values.invoiceId);
      const input = toProofInput(values);
      if (invoice && input.amountMinor > invoice.balanceMinor) {
        form.setError("amount", {
          message: `This invoice has ${formatMoney(invoice.balanceMinor)} left to pay. Enter at most that amount.`,
        });
        return false;
      }
      try {
        await submitProof.mutateAsync(input);
        return true;
      } catch (error) {
        if (!isUploadOff(error)) throw error;
        setUploadOff(true);
        return false;
      }
    },
    onSuccess: (done) => done && onDone(),
  });

  const openInvoices = invoices.filter((invoice) => invoice.balanceMinor > 0);
  const invoiceOptions: Option[] = openInvoices.map((invoice) => {
    const pending = pendingInvoiceIds.has(invoice.id);
    return {
      id: invoice.id,
      name: `${invoice.invoiceNo} · due ${formatDate(invoice.dueDate)}${pending ? " · proof awaiting review" : ""}`,
      disabled: pending,
    };
  });
  const selectedInvoiceId = useWatch({ control: form.control, name: "invoiceId" });
  const selectedPending = !!selectedInvoiceId && pendingInvoiceIds.has(selectedInvoiceId);
  const allPending = openInvoices.length > 0 && openInvoices.every((invoice) => pendingInvoiceIds.has(invoice.id));

  return {
    form,
    submit,
    submitting,
    formError,
    uploadOff,
    invoiceOptions,
    /** The chosen invoice (or every open one) already has a proof awaiting review. */
    proofPending: selectedPending || allPending,
  };
}
