import { useDialogState } from "@/lib/use-dialog-state";
import { usePickupPersonAction } from "./api";
import type { PickupPerson } from "./types";

/** Verify / revoke dialogs for pickup persons (per-student tab and the branch "to verify" list). */
export function usePickupPersonDecisions() {
  const action = usePickupPersonAction();
  const verifyTarget = useDialogState<PickupPerson>();
  const revokeTarget = useDialogState<PickupPerson>();
  return {
    verifyTarget,
    revokeTarget,
    acting: action.isPending,
    confirmVerify: () => {
      if (verifyTarget.item) action.mutate({ id: verifyTarget.item.id, action: "verify" }, { onSuccess: verifyTarget.close });
    },
    confirmRevoke: (reason: string) => {
      if (revokeTarget.item)
        action.mutate({ id: revokeTarget.item.id, action: "revoke", reason }, { onSuccess: revokeTarget.close });
    },
  };
}

export type PickupPersonDecisions = ReturnType<typeof usePickupPersonDecisions>;
