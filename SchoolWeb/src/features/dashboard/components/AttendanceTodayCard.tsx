import { CalendarCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/shared/AnimatedNumber";
import { cn } from "@/lib/cn";
import type { AttendanceToday } from "../types";
import { TodayCard } from "./TodayCard";

const ITEMS: { key: keyof AttendanceToday; label: string; color: string; alert?: string }[] = [
  { key: "present", label: "Present", color: "bg-success" },
  { key: "absent", label: "Absent", color: "bg-error", alert: "text-error" },
  { key: "late", label: "Late", color: "bg-warning" },
  { key: "leave", label: "Leave", color: "bg-primary-300" },
  { key: "unmarked", label: "Unmarked", color: "bg-border-strong" },
];

/** Today's student attendance: one stacked bar and four counts; only a non-zero absent count is coloured. */
export function AttendanceTodayCard({ counts, linked }: { counts: AttendanceToday; linked: boolean }) {
  const value = (key: keyof AttendanceToday) => counts[key] ?? 0;
  const total = ITEMS.reduce((sum, item) => sum + value(item.key), 0);
  // Same rule as the Attendance pages and the API: leave is left out of the percent.
  const counted = counts.present + counts.late + counts.absent;
  const percent = counted > 0 ? Math.round(((counts.present + counts.late) / counted) * 100) : null;

  return (
    <TodayCard title="Attendance today" icon={CalendarCheck} href={linked ? "/attendance" : null}>
      <div className="flex flex-col gap-4">
        {percent !== null && (
          <p className="text-caption text-fg-muted">
            <span className="font-semibold tabular-nums text-fg">{percent}%</span> of marked students are in school
            {counts.unmarked > 0 && ` · ${counts.unmarked} not marked yet`}
          </p>
        )}
        {total > 0 && (
          <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-sunken">
            {ITEMS.map((item) =>
              value(item.key) ? (
                <span
                  key={item.key}
                  className={cn("h-full origin-left animate-fade-in", item.color)}
                  style={{ width: `${(value(item.key) / total) * 100}%` }}
                />
              ) : null,
            )}
          </div>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-5 md:divide-x md:divide-border">
          {ITEMS.map((item) => (
            <div key={item.key} className="flex flex-col gap-1 md:px-4 md:first:pl-0">
              <dt className="flex items-center gap-2 text-caption text-fg-muted">
                <span aria-hidden className={cn("size-2 rounded-full", item.color)} />
                {item.label}
              </dt>
              <dd
                className={cn(
                  "text-[22px] font-semibold leading-7 tabular-nums text-fg",
                  item.alert && value(item.key) > 0 && item.alert,
                )}
              >
                <AnimatedNumber value={value(item.key)} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </TodayCard>
  );
}
