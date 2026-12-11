import { useState } from "react";
import { useSession } from "@/features/auth/session-context";
import { useCan, useCurrentUserId } from "@/features/auth/use-can";
import { useClassOptions } from "@/features/classes/api";
import { useSessionOptions } from "@/features/sessions/api";
import { useDialogState } from "@/lib/use-dialog-state";
import { useApproveFeePlan, useArchiveFeePlan, useFeeHeads, useFeeHeadStatus, useFeePlans } from "./structure-api";
import type { FeeHead, FeePlan } from "./types";
import { useFeeHeadOptions } from "./use-fee-head-options";

interface StructureScope {
  branchId: string | null;
  schoolId: string | null;
}

/** Fee heads of the branch's school and fee plans of one session. */
export function useFeeStructureTab({ branchId, schoolId }: StructureScope) {
  const can = useCan();
  const { session } = useSession();
  const currentUserId = useCurrentUserId();
  const sessions = useSessionOptions(branchId);
  const [chosenSessionId, setSessionId] = useState<string | null>(null);
  const sessionId = sessions.options.some((option) => option.id === chosenSessionId) ? chosenSessionId : sessions.activeId;

  const heads = useFeeHeads(schoolId);
  const plans = useFeePlans(branchId, sessionId);
  const classes = useClassOptions(schoolId);
  const approve = useApproveFeePlan();
  const headDialog = useDialogState<FeeHead | null>();
  const archiveHeadDialog = useDialogState<FeeHead>();
  const headStatus = useFeeHeadStatus();
  const planDialog = useDialogState<FeePlan>();
  const archiveDialog = useDialogState<FeePlan>();
  const archive = useArchiveFeePlan();

  const headOptions = useFeeHeadOptions(schoolId);
  const classNames = new Map(classes.options.map((option) => [option.id, option.name]));

  return {
    branchId,
    schoolId,
    sessionId,
    setSessionId,
    sessionOptions: sessions.options,
    sessionsLoading: sessions.isLoading,
    heads,
    plans,
    headOptions,
    classOptions: classes.options,
    className: (plan: FeePlan) => plan.className ?? classNames.get(plan.classId) ?? "",
    canAdd: can("fees.add"),
    canEdit: can("fees.edit"),
    // Sibling rules are school-wide (owner decision E3): school or global scope only.
    manageSchool: (session?.assignments ?? []).some(
      (a) =>
        a.role === session?.activeRole &&
        (a.scopeType === "GLOBAL" || (a.scopeType === "SCHOOL" && a.schoolId === schoolId)),
    ),
    canApprove: can("fees.approve"),
    currentUserId,
    headDialog,
    archiveHeadDialog,
    headStatus,
    planDialog,
    archiveDialog,
    archive,
    approvingId: approve.isPending ? approve.variables : undefined,
    approvePlan: (plan: FeePlan) => approve.mutate(plan.id),
  };
}

export type FeeStructureTab = ReturnType<typeof useFeeStructureTab>;
