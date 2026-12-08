"use client";

import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { DetailList } from "@/components/shared/DetailList";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate } from "@/lib/format";
import { formatTimeRange } from "@/lib/time";
import { modeLabel } from "../options";
import type { Meeting } from "../types";

interface MeetingDetailDrawerProps {
  meeting: Meeting | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Read-only view of one meeting, opened from a notification (`?open=<meetingId>`). */
export function MeetingDetailDrawer({ meeting, open, onOpenChange }: MeetingDetailDrawerProps) {
  if (!meeting) return null;
  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={`Meeting with ${meeting.staff.name}`}
      description={`${formatDate(meeting.date)} · ${formatTimeRange(meeting.startTime, meeting.endTime)}`}
    >
      <div>
        <StatusBadge status={meeting.status} label={meeting.status === "REQUESTED" ? "Awaiting reply" : undefined} />
      </div>
      <DetailList
        items={[
          { label: "Student", value: meeting.student.name },
          { label: "Guardian", value: meeting.guardian.name },
          { label: "Staff", value: meeting.staff.name },
          { label: "Mode", value: modeLabel(meeting.mode) },
          { label: "Location", value: meeting.location },
          { label: "Agenda", value: meeting.agenda },
          ...(meeting.notes !== undefined ? [{ label: "Notes", value: meeting.notes }] : []),
          { label: "Summary", value: meeting.summary },
        ]}
      />
      {meeting.followUps.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-fg-muted">Follow-ups</span>
          <ul className="flex flex-col gap-1.5">
            {meeting.followUps.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 text-label text-fg">
                <span className="min-w-0 flex-1">{item.title}</span>
                <span className="whitespace-nowrap text-caption text-fg-muted">Due {formatDate(item.dueDate)}</span>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </DetailDrawer>
  );
}
