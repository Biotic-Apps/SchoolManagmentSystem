"use client";

import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { STATUS_CHOICES, type StatusChoice } from "../options";
import type { AttendanceStatus } from "../types";

// Picked chip: solid semantic fill (present green, absent red, late / half day amber, leave blue).
const SELECTED: Record<StatusChoice["tone"], string> = {
  success: "border-success bg-success text-on-primary",
  error: "border-error bg-error text-on-primary",
  warning: "border-warning bg-warning text-on-primary",
  info: "border-info bg-info text-on-primary",
  primary: "border-primary bg-primary text-on-primary",
  neutral: "border-neutral bg-neutral text-on-primary",
};

// Unpicked chip: neutral outline; hover hints at the status colour.
const HOVER: Record<StatusChoice["tone"], string> = {
  success: "hover:border-success-border hover:bg-success-soft hover:text-success",
  error: "hover:border-error-border hover:bg-error-soft hover:text-error",
  warning: "hover:border-warning-border hover:bg-warning-soft hover:text-warning",
  info: "hover:border-info-border hover:bg-info-soft hover:text-info",
  primary: "hover:border-primary-200 hover:bg-primary-50 hover:text-on-selected",
  neutral: "hover:border-neutral-border hover:bg-neutral-soft hover:text-neutral",
};

interface StatusChipsProps {
  value: AttendanceStatus | null;
  onChange: (status: AttendanceStatus) => void;
  disabled?: boolean;
  /** Student name, for screen readers. */
  label: string;
}

/** One-tap attendance marking: P / A / L / Lv / ½. */
export function StatusChips({ value, onChange, disabled, label }: StatusChipsProps) {
  return (
    <div role="radiogroup" aria-label={`Attendance for ${label}`} className="flex gap-1">
      {STATUS_CHOICES.map((choice) => {
        const selected = value === choice.id;
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={choice.label}
            title={choice.label}
            disabled={disabled}
            onClick={() => onChange(choice.id)}
            className={cn(
              "grid h-11 min-w-11 place-items-center rounded-input border px-2 text-label font-semibold tabular-nums sm:h-9 sm:min-w-9",
              "transition-colors duration-(--dur-quick) disabled:cursor-not-allowed",
              focusRing,
              selected
                ? SELECTED[choice.tone]
                : cn("border-border-strong bg-surface text-fg-muted", !disabled && HOVER[choice.tone]),
              disabled && !selected && "opacity-50",
            )}
          >
            {choice.short}
          </button>
        );
      })}
    </div>
  );
}
