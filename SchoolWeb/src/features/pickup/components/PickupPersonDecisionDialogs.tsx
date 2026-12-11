"use client";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ReasonDialog } from "@/components/shared/ReasonDialog";
import type { PickupPersonDecisions } from "../use-pickup-person-decisions";

export function PickupPersonDecisionDialogs({ decisions }: { decisions: PickupPersonDecisions }) {
  const verifying = decisions.verifyTarget.item;
  return (
    <>
      <ConfirmDialog
        open={decisions.verifyTarget.open}
        onOpenChange={decisions.verifyTarget.onOpenChange}
        title="Verify this pickup person?"
        description={`Check the CNIC and photo of ${verifying?.name ?? "this person"} first. Once verified, the gate can release the student to them.`}
        confirmLabel="Verify"
        loading={decisions.acting}
        onConfirm={decisions.confirmVerify}
      />
      <ReasonDialog
        open={decisions.revokeTarget.open}
        onOpenChange={decisions.revokeTarget.onOpenChange}
        title="Revoke pickup authorization?"
        description={`${decisions.revokeTarget.item?.name ?? "This person"} will be blocked at the gate.`}
        submitLabel="Revoke"
        submitting={decisions.acting}
        onSubmit={decisions.confirmRevoke}
      />
    </>
  );
}
