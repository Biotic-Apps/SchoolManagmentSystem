import { useState } from "react";
import { ApiError, hasErrorCode } from "@/lib/api-error";
import { errorMessage } from "@/lib/error-messages";
import { useServerForm } from "@/lib/use-server-form";
import { toVerifyInput, verifyProofDefaults, verifyProofSchema, type VerifyProofValues } from "./proof-schemas";
import { useRejectProof, useVerifyProof } from "./proofs-api";
import type { PaymentProof } from "./types";

export type ProofReviewDialog = "verify" | "reject";

/** Verify (creates the payment) or reject one submitted proof. */
export function useProofReview(proof: PaymentProof | null, onDone: () => void) {
  const [dialog, setDialog] = useState<ProofReviewDialog | null>(null);
  const verify = useVerifyProof();
  const reject = useRejectProof();

  const finish = () => {
    setDialog(null);
    onDone();
  };

  const claimedMinor = proof?.amountMinor ?? 0;
  // Set when the API reports the bank reference is already recorded (audit F-06).
  const [duplicate, setDuplicate] = useState<string | null>(null);

  const verifyForm = useServerForm<VerifyProofValues>({
    schema: verifyProofSchema,
    defaultValues: verifyProofDefaults(claimedMinor),
    onSubmit: async (values) => {
      try {
        return await verify.mutateAsync({ id: proof?.id ?? "", ...toVerifyInput(values, claimedMinor) });
      } catch (error) {
        if (errorDetailCode(error) === "DUPLICATE_REFERENCE") setDuplicate(errorMessage(error));
        // The branch's books are closed for that date: choose a later "Received on".
        if (hasErrorCode(error, "RECORD_LOCKED")) verifyForm.form.setError("receivedOn", { message: errorMessage(error) });
        throw error;
      }
    },
    onSuccess: finish,
  });

  const closeDialog = (open: boolean) => {
    if (open) return;
    setDialog(null);
    setDuplicate(null);
    reject.reset();
    verifyForm.form.reset(verifyProofDefaults(claimedMinor));
  };

  const openDialog = (next: ProofReviewDialog | null) => {
    if (next === "verify") verifyForm.form.reset(verifyProofDefaults(claimedMinor));
    setDuplicate(null);
    setDialog(next);
  };

  return {
    dialog,
    openDialog,
    closeDialog,
    verifyForm,
    duplicate,
    reject: {
      submitting: reject.isPending,
      error: reject.error ? errorMessage(reject.error) : null,
      submit: (reason: string) => proof && reject.mutate({ id: proof.id, reason }, { onSuccess: finish }),
    },
    pending: proof?.status === "SUBMITTED",
  };
}

function errorDetailCode(error: unknown): string | undefined {
  return error instanceof ApiError ? (error.details as { code?: string } | undefined)?.code : undefined;
}
