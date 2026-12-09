import type { CSSProperties } from "react";

// Quiet, distinguishable hues from the token set (no raw hex), one per subject.
const ACCENTS = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--accent-cyan)",
  "var(--accent-pink)",
  "var(--accent-green)",
  "var(--info)",
  "var(--chart-5)",
];

/** Stable accent colour for a subject (same subject, same colour on every grid). */
export function subjectAccent(subjectId: string): CSSProperties {
  let hash = 0;
  for (let i = 0; i < subjectId.length; i += 1) hash = (hash * 31 + subjectId.charCodeAt(i)) | 0;
  return { borderInlineStartColor: ACCENTS[Math.abs(hash) % ACCENTS.length] };
}

/** Left accent bar of a subject chip inside a timetable cell. */
export const SUBJECT_CHIP = "flex w-full min-w-0 max-w-full flex-col gap-0.5 border-s-[3px] ps-2";
