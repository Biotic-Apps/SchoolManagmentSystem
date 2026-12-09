"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { CheckboxField } from "@/components/shared/form/CheckboxField";
import { MoneyField } from "@/components/shared/form/MoneyField";
import { TextField } from "@/components/shared/form/TextField";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { useProofReview } from "../../use-proof-review";

interface VerifyProofDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: ReturnType<typeof useProofReview>["verifyForm"];
  /** Amount the parent claimed (the default and the maximum). */
  claimedMinor: number;
  /** API message when the bank reference is already recorded. */
  duplicate: string | null;
}

export function VerifyProofDialog({ open, onOpenChange, form, claimedMinor, duplicate }: VerifyProofDialogProps) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Verify proof"
      description="Verifying creates a payment for this amount, allocates it to the invoice and issues a receipt."
      submitLabel="Verify and record payment"
      submitting={form.submitting}
      onSubmit={form.submit}
      form={form.form}
      error={duplicate ? null : form.formError}
    >
      <MoneyField
        name="amount"
        label="Amount received"
        hint={`Lower it if the bank statement shows less. At most ${formatMoney(claimedMinor)} (the amount claimed).`}
      />
      <TextField
        name="receivedOn"
        label="Received on"
        type="date"
        max={todayIso()}
        hint="Leave empty to use the date the parent paid."
      />
      <TextareaField name="note" label="Note" />
      {duplicate && (
        <div className="flex flex-col gap-3">
          <InlineNotice tone="warning">{duplicate}</InlineNotice>
          <CheckboxField name="confirmDuplicateReference" label="This transfer really covers both — verify anyway" />
        </div>
      )}
    </FormDialog>
  );
}
