import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth/session-context";
import { useCan } from "@/features/auth/use-can";
import { useHealthAlerts } from "@/features/health/alerts-api";
import { errorMessage } from "@/lib/error-messages";
import { todayIso } from "@/lib/dates";
import { isHeldForReview, notifyActionResult } from "@/lib/probation";
import { toast } from "@/lib/toast";
import { attendanceKeys, useRegister, useSaveRegister, useSubmitRegister } from "./api";
import { isAlreadySubmitted, isNonWorkingDay, isRecordLocked, registerFromConflict } from "./register-errors";
import type { Register } from "./types";
import { useRegisterEditor } from "./use-register-editor";

const EDITABLE = new Set(["UNMARKED", "DRAFT"]);
const CLOSED = new Set(["SUBMITTED", "LOCKED"]);

/** Register for one section and day: load, mark locally, save draft or submit. */
export function useRegisterTab(sectionId: string | null, date: string) {
  const can = useCan();
  const isHelper = useSession().session?.activeRole === "HELPER";
  const queryClient = useQueryClient();
  const query = useRegister(sectionId, date);
  const register = query.data;
  const editor = useRegisterEditor(register);
  const alerts = useHealthAlerts(sectionId);
  const save = useSaveRegister();
  const submit = useSubmitRegister();
  const [notice, setNotice] = useState<string | null>(null);

  const status = register?.status;
  const canEdit = can("attendance.edit") && !!status && EDITABLE.has(status);
  const canSubmit = canEdit && can("attendance.submit") && !isHelper;
  // A submitted / locked register keeps its marks (changes need a correction), but students
  // with no mark yet — e.g. enrolled after the submit — can still be marked by anyone who takes it.
  const closed = can("attendance.edit") && !isHelper && !!status && CLOSED.has(status);
  const unmarkedRows = closed ? (register?.entries.filter((entry) => !entry.entryId).length ?? 0) : 0;
  const canFill = unmarkedRows > 0;
  const isRowEditable = (row: { entryId: string | null }) => canEdit || (canFill && !row.entryId);
  const queryKey = attendanceKeys.register(sectionId, date);

  const handleError = (error: unknown) => {
    if (isAlreadySubmitted(error)) {
      const current = registerFromConflict(error);
      if (current) queryClient.setQueryData<Register>(queryKey, current);
      else void query.refetch();
      setNotice("Someone else submitted this register while you were marking it. Their version is shown below.");
      return;
    }
    if (isRecordLocked(error)) {
      void query.refetch();
      setNotice("This register is locked. Use “Request correction” on a student to change a mark.");
      return;
    }
    toast.error(errorMessage(error));
  };

  const input = () => ({ sectionId: sectionId ?? "", date, entries: editor.entries });

  const saveDraft = () => {
    setNotice(null);
    save.mutate(input(), {
      onSuccess: (saved) => {
        if (saved) queryClient.setQueryData(queryKey, saved);
        else void query.refetch();
        editor.reset();
      },
      onError: handleError,
    });
  };

  const submitRegister = () => {
    setNotice(null);
    submit.mutate(input(), {
      onSuccess: (result) => {
        // A past day submitted late is held for approval (principal, or super admin for a principal), not a probation review.
        if (isHeldForReview(result) && date < todayIso()) {
          toast.info("Late register sent for approval — this day's attendance applies once it's approved");
        } else {
          notifyActionResult(result, "Attendance submitted");
        }
        editor.reset();
        void queryClient.invalidateQueries({ queryKey });
      },
      onError: handleError,
    });
  };

  return {
    query,
    register,
    editor,
    alerts: alerts.data ?? [],
    nonWorkingDay: isNonWorkingDay(query.error),
    notice,
    canEdit,
    canSubmit,
    canFill,
    unmarkedRows,
    isRowEditable,
    isHelper,
    canCorrect: closed,
    saveDraft,
    submitRegister,
    saving: save.isPending,
    submitting: submit.isPending,
  };
}

export type RegisterTabState = ReturnType<typeof useRegisterTab>;
