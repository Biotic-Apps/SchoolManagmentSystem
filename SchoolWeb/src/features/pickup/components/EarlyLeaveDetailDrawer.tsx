"use client";

import { Check, X } from "lucide-react";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { DetailList } from "@/components/shared/DetailList";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/format";
import { formatTime } from "@/lib/time";
import { canDecideRow, classSectionOf } from "../early-leave-columns";
import type { EarlyLeave } from "../types";

interface EarlyLeaveDetailDrawerProps {
  leave: EarlyLeave | null;
  onClose: () => void;
  /** Approve / reject, when the viewer may decide. */
  onApprove?: (leave: EarlyLeave) => void;
  onReject?: (leave: EarlyLeave) => void;
}

/** One early-leave request, opened from a notification (`?open=<earlyLeaveId>`). */
export function EarlyLeaveDetailDrawer({ leave, onClose, onApprove, onReject }: EarlyLeaveDetailDrawerProps) {
  if (!leave) return null;
  const decidable = canDecideRow(leave);
  return (
    <DetailDrawer
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Early leave: ${leave.student.name}`}
      description={[classSectionOf(leave.student), `${formatDate(leave.date)} · ${formatTime(leave.time)}`]
        .filter(Boolean)
        .join(" · ")}
      actions={
        decidable &&
        onApprove &&
        onReject && (
          <>
            <Button size="sm" onClick={() => onApprove(leave)}>
              <Check />
              Approve
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onReject(leave)}>
              <X />
              Reject
            </Button>
          </>
        )
      }
    >
      <div>
        <StatusBadge status={leave.status} />
      </div>
      <DetailList
        items={[
          { label: "Reason", value: leave.reason },
          { label: "Pickup person", value: leave.pickupPerson?.name },
          { label: "Requested by", value: leave.requestedBy?.name },
          { label: "Decided by", value: leave.decidedBy?.name },
        ]}
      />
    </DetailDrawer>
  );
}
