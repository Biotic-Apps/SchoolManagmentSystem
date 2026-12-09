import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

const BARS = [62, 78, 70, 88, 82, 96];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Decorative preview card on the sign-in panel: a week of attendance, today's bar in the (school's) primary colour. */
export function AuthStatCard({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("w-full max-w-xs rounded-card border border-border bg-surface p-4 text-fg shadow-xs", className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-caption font-medium text-fg-muted">Attendance this week</span>
        <span className="inline-flex h-[22px] items-center rounded-input bg-success-soft px-2 text-micro font-medium text-success ring-1 ring-inset ring-success-border">
          +2% vs last week
        </span>
      </div>
      <p className="mt-1 text-[28px] font-semibold leading-9 tracking-[-0.01em] tabular-nums">96%</p>
      <div className="mt-3 flex h-14 items-end gap-2">
        {BARS.map((height, index) => (
          <span key={DAYS[index]} className="flex h-full flex-1 flex-col justify-end gap-1">
            <span
              style={{ height: `${height}%`, "--bar-delay": `${300 + index * 70}ms` } as CSSProperties}
              className={cn("auth-bar-grow w-full rounded-t-[3px]", index === BARS.length - 1 ? "bg-primary" : "bg-border")}
            />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2">
        {DAYS.map((day) => (
          <span key={day} className="flex-1 text-center text-micro text-fg-subtle">
            {day}
          </span>
        ))}
      </div>
    </div>
  );
}
