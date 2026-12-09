import { z } from "zod";
import { todayIso } from "@/lib/dates";
import { moneyText, toMinor, toMoneyText } from "@/lib/money";
import { blankToUndefined, isoDate, optionalIsoDate, optionalText, requiredText } from "@/lib/validation";
import type { ProofInput } from "./proofs-api";
import type { ProofMethod } from "./types";

export const verifyProofSchema = z.object({
  receivedOn: optionalIsoDate,
  /** What the bank statement shows; blank = the amount the parent claimed. */
  amount: moneyText("the amount received", { required: false }),
  note: optionalText(500),
  /** The same bank reference is already recorded and this transfer really covers both. */
  confirmDuplicateReference: z.boolean(),
});
export type VerifyProofValues = z.infer<typeof verifyProofSchema>;

export const verifyProofDefaults = (claimedMinor?: number): VerifyProofValues => ({
  receivedOn: "",
  amount: claimedMinor ? toMoneyText(claimedMinor) : "",
  note: "",
  confirmDuplicateReference: false,
});

/** amountMinor is sent only when the accountant corrected it (audit F-06). */
export function toVerifyInput(values: VerifyProofValues, claimedMinor: number) {
  const amountMinor = toMinor(values.amount);
  return {
    receivedOn: blankToUndefined(values.receivedOn),
    note: blankToUndefined(values.note),
    amountMinor: amountMinor !== null && amountMinor !== claimedMinor ? amountMinor : undefined,
    confirmDuplicateReference: values.confirmDuplicateReference || undefined,
  };
}

export const uploadProofSchema = z.object({
  invoiceId: z.string().min(1, "Choose the invoice you paid"),
  amount: moneyText("the amount paid"),
  paidOn: isoDate.refine((value) => value <= todayIso(), "The date can't be in the future"),
  method: z.string().min(1, "Choose how you paid"),
  reference: requiredText("the transaction reference", 80),
  fileId: z.string().min(1, "Attach the receipt or screenshot"),
});
export type UploadProofValues = z.infer<typeof uploadProofSchema>;

export const uploadProofDefaults = (invoiceId?: string): UploadProofValues => ({
  invoiceId: invoiceId ?? "",
  amount: "",
  paidOn: todayIso(),
  method: "BANK",
  reference: "",
  fileId: "",
});

export function toProofInput(values: UploadProofValues): ProofInput {
  return {
    invoiceId: values.invoiceId,
    amountMinor: toMinor(values.amount) ?? 0,
    paidOn: values.paidOn,
    method: values.method as ProofMethod,
    reference: values.reference.trim(),
    fileId: values.fileId,
  };
}
