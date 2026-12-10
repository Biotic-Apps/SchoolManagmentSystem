import { useAttendanceSummary, useUnmarkedSections } from "./summary-api";
import type { SectionAttendanceRow } from "./types";

const isSubmitted = (row: SectionAttendanceRow) => row.status === "SUBMITTED" || row.status === "LOCKED";

/**
 * Branch totals, same rule as the dashboard card: only submitted registers
 * count (a draft is still unmarked) and a half day counts as present.
 */
function totals(rows: SectionAttendanceRow[]) {
  const sum = (pick: (row: SectionAttendanceRow) => number) =>
    rows.reduce((acc, row) => acc + (isSubmitted(row) ? pick(row) : 0), 0);
  const present = sum((row) => row.present + (row.halfDay ?? 0));
  const absent = sum((row) => row.absent);
  const late = sum((row) => row.late);
  const leave = sum((row) => row.leave);
  const total = rows.reduce((acc, row) => acc + row.total, 0);
  const marked = present + absent + late + leave;
  return {
    present,
    absent,
    late,
    leave,
    total,
    unmarked: Math.max(0, total - marked),
    // Leave is left out of the percent (same rule as the API, register and dashboard).
    percent: marked - leave ? Math.round(((present + late) / (marked - leave)) * 100) : null,
  };
}

/** Per-section attendance for a branch and day, plus sections with no submitted register. */
export function useBranchSummary(branchId: string | null, date: string) {
  const summary = useAttendanceSummary(branchId, date);
  const unmarked = useUnmarkedSections(branchId, date);
  const rows = summary.data ?? [];
  return {
    summary,
    unmarked,
    rows,
    totals: totals(rows),
    submittedCount: rows.filter(isSubmitted).length,
  };
}
