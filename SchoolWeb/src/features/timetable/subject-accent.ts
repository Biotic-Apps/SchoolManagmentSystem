import type { CSSProperties } from "react";

// Shades of the one brand purple (owner, 2026-12-09), one per subject; the subject name tells them apart.
const ACCENTS = [
  "var(--brand-600)",
  "var(--brand-300)",
  "var(--brand-800)",
  "var(--brand-500)",
  "var(--brand-200)",
  "var(--brand-900)",
  "var(--brand-700)",
];

/** Stable accent colour for a subject (same subject, same colour on every grid). */
export function subjectAccent(subjectId: string): CSSProperties {
  let hash = 0;
  for (let i = 0; i < subjectId.length; i += 1) hash = (hash * 31 + subjectId.charCodeAt(i)) | 0;
  return { borderInlineStartColor: ACCENTS[Math.abs(hash) % ACCENTS.length] };
}

/** Left accent bar of a subject chip inside a timetable cell. */
export const SUBJECT_CHIP = "flex w-full min-w-0 max-w-full flex-col gap-0.5 border-s-[3px] ps-2";
