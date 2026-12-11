"use client";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import type { RunActionsState } from "../use-run-actions";

const COPY = {
  // Live QA: the button said "Send for approval" but pressing it approves the run at once.
  approve: {
    title: "Approve this payroll run?",
    description:
      "You approve the salaries now and they can be paid. Your own salary line, and the principal's, go to the super admin instead: nobody approves their own salary. Adjustments for this month are approved with the run.",
    confirmLabel: "Approve payroll",
  },
  close: {
    title: "Close this payroll run?",
    description: "Every salary is paid. Closing locks the run; payments can no longer be recorded against it.",
    confirmLabel: "Close run",
  },
};

export function RunConfirmDialog({ actions }: { actions: RunActionsState }) {
  const copy = COPY[actions.confirm.item ?? "approve"];
  return (
    <ConfirmDialog
      open={actions.confirm.open}
      onOpenChange={actions.confirm.onOpenChange}
      title={copy.title}
      description={copy.description}
      confirmLabel={copy.confirmLabel}
      loading={actions.confirming}
      onConfirm={actions.confirmAction}
    />
  );
}
