"use client";

import { CalendarDays, FileText, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { AttachmentList } from "@/components/shared/AttachmentList";
import { todayIso } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import type { Homework } from "../types";

interface HomeworkCardProps {
  homework: Homework;
  onSelect: () => void;
  /** Parent/student view: hide submission counts, show due status. */
  compact?: boolean;
  /** Shown when the viewer may remove this homework (their own, or homework.delete). */
  onDelete?: () => void;
}

/** Whole calendar days since the epoch for a "YYYY-MM-DD" date (no time-of-day or zone drift). */
function dayNumber(iso: string): number {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** Calendar days from today to the due date: due on the 12th, today the 8th → "Due in 4 days". */
export function dueLabel(dueDate: string, today = todayIso()): { text: string; overdue: boolean } {
  const diff = dayNumber(dueDate) - dayNumber(today);
  if (diff < 0) return { text: `Overdue by ${Math.abs(diff)} day${diff === -1 ? "" : "s"}`, overdue: true };
  if (diff === 0) return { text: "Due today", overdue: false };
  if (diff === 1) return { text: "Due tomorrow", overdue: false };
  return { text: `Due in ${diff} days`, overdue: false };
}

/** Child view badge: "Graded 9/10" once marked, else the submission state. */
function submissionLabel(homework: Homework): string | undefined {
  const sub = homework.mySubmission;
  if (!sub || sub.status !== "GRADED") return undefined;
  if (sub.marks != null) return `Graded ${sub.marks}${homework.maxMarks != null ? `/${homework.maxMarks}` : ""}`;
  return sub.grade ? `Graded ${sub.grade}` : "Graded";
}

export function HomeworkCard({ homework, onSelect, compact, onDelete }: HomeworkCardProps) {
  const due = dueLabel(homework.dueDate);
  const sub = compact ? homework.mySubmission : null;
  const graded = sub?.status === "GRADED";

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-body font-semibold text-fg">{homework.title}</h3>
          <p className="text-caption text-fg-muted">
            {homework.subject.name} &middot; {homework.className} {homework.sectionName}
          </p>
        </div>
        {sub ? (
          <StatusBadge status={sub.status} label={submissionLabel(homework)} />
        ) : (
          <StatusBadge status={homework.status} />
        )}
      </div>

      <p className="line-clamp-2 text-label text-fg-muted">{homework.description}</p>

      <div className="flex flex-wrap items-center gap-3 text-caption text-fg-muted">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5" />
          {formatDate(homework.dueDate)}
        </span>
        {!sub && due.overdue && <span className="font-medium text-error">{due.text}</span>}
        {!sub && !due.overdue && <span>{due.text}</span>}
        {homework.maxMarks != null && (
          <span className="inline-flex items-center gap-1">
            <FileText className="size-3.5" />
            Max: {homework.maxMarks}
          </span>
        )}
        {!compact && (
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />
            {homework.submissionCount} submitted &middot; {homework.gradedCount} graded
          </span>
        )}
      </div>

      {homework.attachments.length > 0 && (
        <AttachmentList items={homework.attachments} />
      )}

      <div className="flex justify-end gap-2">
        {onDelete && (
          <Button variant="ghost" size="sm" onClick={onDelete} aria-label={`Delete ${homework.title}`}>
            <Trash2 />
            Delete
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onSelect}>
          {!compact ? "View submissions" : graded ? "View" : "View / Submit"}
        </Button>
      </div>
    </Card>
  );
}
