import { useMemo, useState } from "react";
import { useIsParent } from "@/features/auth/use-active-child";
import { useCan } from "@/features/auth/use-can";
import { usePickupPersons } from "./api";
import { pickupPersonColumns } from "./pickup-person-columns";
import { usePickupPersonDecisions } from "./use-pickup-person-decisions";

/** Authorized pickup persons of a student: office verifies / revokes, parents add new ones. */
export function usePickupPersonsTab(studentId: string, readOnly: boolean) {
  const can = useCan();
  const isParent = useIsParent();
  const query = usePickupPersons(studentId);
  const decisions = usePickupPersonDecisions();
  const [adding, setAdding] = useState(false);

  const canManage = !readOnly && !isParent && can("pickup.edit");
  const { show: showVerify } = decisions.verifyTarget;
  const { show: showRevoke } = decisions.revokeTarget;
  const columns = useMemo(
    () => pickupPersonColumns(canManage ? { onVerify: showVerify, onRevoke: showRevoke } : null),
    [canManage, showVerify, showRevoke],
  );

  return { query, columns, canAdd: isParent, adding, setAdding, decisions };
}
