export type NotificationChannel = "EMAIL" | "SMS" | "PUSH" | "WHATSAPP";

export type FailedRecipient = string | { name?: string | null; contact?: string | null };

export interface FailedNotification {
  id: string;
  recipient: FailedRecipient | null;
  channel: NotificationChannel | string;
  category: string;
  attempts: number;
  lastError: string | null;
  at: string;
}

export type JobRunStatus = "RUNNING" | "DONE" | "FAILED";

export interface JobRun {
  id: string;
  queue: string;
  /** Job identifier, e.g. "fees.generateInvoices". */
  name: string;
  /** Readable name ("Generate invoices") and module ("Fees"); optional for older API versions. */
  label?: string | null;
  category?: string | null;
  status: JobRunStatus | string;
  attempts?: number | null;
  error?: string | null;
  startedAt?: string | null;
  createdAt?: string | null;
  finishedAt?: string | null;
}

export type LastBackupInfo = string | { finishedAt?: string | null; startedAt?: string | null } | null;

export interface SystemHealth {
  db: string;
  queue: { driver: string; waiting: number; failed: number };
  storage: { driver: string; ok: boolean };
  /** `enabled` false: uploads are stored without a virus scan. Optional for older API versions. */
  antivirus?: { enabled: boolean; ok: boolean | null };
  lastBackup: LastBackupInfo;
  lastRestoreVerified: string | null;
  version: string;
  /** Channels with no provider: messages are only written to the server log. Optional for older API versions. */
  logOnlyChannels?: DeliveryChannel[];
}

export type DeliveryChannel = "EMAIL" | "SMS" | "WHATSAPP" | "PUSH";

export type FailedNotificationFilters = { channel?: string; from?: string; to?: string };

export type SupportJobFilters = { queue?: string; status?: string; from?: string };
