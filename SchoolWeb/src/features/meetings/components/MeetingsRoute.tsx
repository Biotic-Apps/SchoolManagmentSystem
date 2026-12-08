"use client";

import { useIsParent } from "@/features/auth/use-active-child";
import { useDialogState } from "@/lib/use-dialog-state";
import { useOpenId, useShowLinked } from "@/lib/use-open-link";
import { useMeeting } from "../api";
import type { Meeting } from "../types";
import { MeetingDetailDrawer } from "./MeetingDetailDrawer";
import { ParentMeetings } from "./ParentMeetings";
import { StaffMeetings } from "./StaffMeetings";

export function MeetingsRoute() {
  const isParent = useIsParent();
  // `?open=<meetingId>` (notification link) opens that meeting.
  const linked = useMeeting(useOpenId());
  const detail = useDialogState<Meeting>();
  useShowLinked(linked.data, detail.show);

  return (
    <>
      {isParent ? <ParentMeetings /> : <StaffMeetings />}
      <MeetingDetailDrawer meeting={detail.item} open={detail.open} onOpenChange={detail.onOpenChange} />
    </>
  );
}
