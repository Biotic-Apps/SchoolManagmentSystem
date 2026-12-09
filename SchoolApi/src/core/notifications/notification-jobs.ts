import type { EmailExtras } from './channels/channel-message';
import type { NotificationChannel } from '../../generated/prisma/client';

export const NOTIFICATION_JOBS = {
  SEND: 'notifications.send',
  DIRECT: 'notifications.direct',
} as const;

export interface NotifyInput {
  userIds: string[];
  category: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** External channels in addition to the in-app row. */
  channels?: Exclude<NotificationChannel, 'IN_APP'>[];
  /** In-app only, no push (e.g. messages outside office hours). */
  silent?: boolean;
  /**
   * Set by NotificationService (callers leave it out): a retried send job
   * skips recipients whose "<dedupeKey>:<userId>" row exists (audit #3).
   */
  dedupeKey?: string;
}

/** One-off message with no stored row (e.g. password reset codes, OTPs). */
export interface DirectMessageInput {
  /**
   * Account to reach; or give an explicit address in `to` (no account
   * needed; a userId given with it only picks the school sender name).
   */
  userId?: string;
  /** School the message belongs to when there is no account (sender name, SMS relay outbox). */
  schoolId?: string | null;
  to?: { phone?: string | null; email?: string | null };
  channel: Exclude<NotificationChannel, 'IN_APP'>;
  title: string;
  body: string;
  /** EMAIL only: code / button shown in the HTML part. */
  extras?: EmailExtras;
}
