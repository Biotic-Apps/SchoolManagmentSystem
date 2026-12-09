"use client";

import { ReasonDialog } from "@/components/shared/ReasonDialog";
import { useForceCloseSession, useReopenSession } from "../api";
import type { AcademicSession } from "../types";

interface SessionReopenDialogProps {
  session: AcademicSession | null | undefined;
  onClose: () => void;
}

/** Super admin: reopen a closed session with a reason (kept in the audit log). */
export function SessionReopenDialog({ session, onClose }: SessionReopenDialogProps) {
  const mutation = useReopenSession();
  return (
    <ReasonDialog
      open={!!session}
      onOpenChange={(open) => !open && onClose()}
      title={`Reopen ${session?.name ?? "session"}?`}
      description="The session becomes active again and can be edited. No other session of the branch may be active."
      submitLabel="Reopen session"
      submitting={mutation.isPending}
      onSubmit={(reason) => session && mutation.mutate({ id: session.id, reason }, { onSuccess: onClose })}
    />
  );
}

/** Super admin: close although exams are unpublished or promotions unapplied. */
export function SessionForceCloseDialog({ session, onClose }: SessionReopenDialogProps) {
  const mutation = useForceCloseSession();
  return (
    <ReasonDialog
      open={!!session}
      onOpenChange={(open) => !open && onClose()}
      title={`Force close ${session?.name ?? "session"}?`}
      description="Use this only when an exam was never held or a promotion cannot be applied (for example the student has left). Students still active in the session must be promoted or marked as left first. The reason is kept in the audit log."
      submitLabel="Force close"
      submitting={mutation.isPending}
      onSubmit={(reason) => session && mutation.mutate({ id: session.id, reason }, { onSuccess: onClose })}
    />
  );
}
