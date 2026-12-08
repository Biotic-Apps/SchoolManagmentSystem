import { useReportJobStatus } from "./api";
import type { RecentExport, ReportJob } from "./types";

const POLL_MS = 2000;
/** The API reports QUEUED / RUNNING / DONE / FAILED (tasks/job-status.dto.ts); older names kept for safety. */
const DONE = new Set(["DONE", "READY", "COMPLETED", "FAILED"]);

const statusOf = (job: ReportJob | undefined) => job?.status?.toUpperCase() ?? "QUEUED";
const isDone = (job: ReportJob | undefined) => DONE.has(statusOf(job));

/** Polls one export every 2 s until it is ready or failed (finished ones from the list are not polled). */
export function useReportJob(item: RecentExport) {
  const listedDone = isDone(item);
  const query = useReportJobStatus(item.jobId, (job) => (isDone(job) ? false : POLL_MS), !listedDone);
  const job = listedDone ? item : query.data;
  const failed = statusOf(job) === "FAILED" || !!query.error;
  return {
    status: failed ? "FAILED" : statusOf(job),
    fileUrl: job?.fileUrl ?? null,
    running: !failed && !isDone(job),
    failed,
    errorText: job?.error ?? null,
  };
}
