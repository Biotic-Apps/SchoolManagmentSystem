export const QUEUES = {
  NOTIFICATIONS: 'notifications',
  DOCUMENTS: 'documents',
  REPORTS: 'reports',
  IMPORTS: 'imports',
  PAYROLL: 'payroll',
  MAINTENANCE: 'maintenance',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/** Queues that have processors (and therefore BullMQ workers) today. */
export const ACTIVE_QUEUES: QueueName[] = [
  QUEUES.NOTIFICATIONS,
  QUEUES.DOCUMENTS,
  QUEUES.REPORTS,
  QUEUES.IMPORTS,
  QUEUES.PAYROLL,
  QUEUES.MAINTENANCE,
];

/**
 * BullMQ queue of the long maintenance jobs (audit academics-ops #5): backups,
 * restore checks and school deletion can run for half an hour, so they get
 * their own worker and never hold up the 5-minute attendance lock, diary
 * check or reminders on the maintenance worker. Their logical queue (registry,
 * job_runs, Settings › Support) stays `maintenance`.
 */
export const LONG_MAINTENANCE_QUEUE = 'maintenance-long';

const LONG_MAINTENANCE_JOBS = new Set<string>([
  'maintenance.backup',
  'maintenance.backupNightly',
  'maintenance.backupVerify',
  'maintenance.backupVerifyWeekly',
  'schools.delete',
]);

/** The BullMQ queue a job is added to. */
export function bullmqQueueFor(queue: QueueName, name: string): string {
  return queue === QUEUES.MAINTENANCE && LONG_MAINTENANCE_JOBS.has(name)
    ? LONG_MAINTENANCE_QUEUE
    : queue;
}
