"use client";

import { ReasonDialog } from "@/components/shared/ReasonDialog";
import { useReopenSession } from "../api";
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
