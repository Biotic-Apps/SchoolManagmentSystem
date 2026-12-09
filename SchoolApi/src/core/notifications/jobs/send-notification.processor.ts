import { Injectable, OnModuleInit } from '@nestjs/common';
import type { JobProcessor } from '../../jobs/job-processor';
import { JobProcessorRegistry } from '../../jobs/job-processor.registry';
import { QUEUES } from '../../jobs/queues';
import { ChannelRegistry } from '../channels/channel-registry';
import type { ChannelMessage } from '../channels/channel-message';
import { allowedChannels, type ExternalChannel } from '../channel-switches';
import { isCritical } from '../notification-categories';
import { NOTIFICATION_JOBS, type NotifyInput } from '../notification-jobs';
import {
  NotificationsRepository,
  type NotificationWithDeliveries,
} from '../notifications.repository';
import { RecipientSwitches } from './recipient-switches';

type Recipient = Awaited<
  ReturnType<NotificationsRepository['recipients']>
>[number];

function channelsFor(
  recipient: Recipient,
  wanted: ExternalChannel[],
): ExternalChannel[] {
  return wanted.filter(
    (channel) =>
      (channel === 'PUSH' && recipient.devices.length > 0) ||
      (channel === 'EMAIL' && !!recipient.email) ||
      (channel === 'SMS' && !!recipient.phone) ||
      (channel === 'WHATSAPP' && !!recipient.phone),
  );
}

/**
 * Creates in-app rows and delivers external channels for each recipient.
 * Channels switched off by the recipient's school(s) are not created at all;
 * a category with in-app off gets a SKIPPED in-app delivery (hidden from the
 * inbox) and nothing at all when no external channel is left.
 */
@Injectable()
export class SendNotificationProcessor
  implements JobProcessor<NotifyInput>, OnModuleInit
{
  readonly queue = QUEUES.NOTIFICATIONS;
  readonly name = NOTIFICATION_JOBS.SEND;

  constructor(
    private readonly registry: JobProcessorRegistry,
    private readonly repository: NotificationsRepository,
    private readonly channels: ChannelRegistry,
    private readonly switches: RecipientSwitches,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async process(input: NotifyInput): Promise<void> {
    const recipients = await this.repository.recipients(input.userIds);
    if (recipients.length === 0) return;
    const muted = isCritical(input.category)
      ? new Set<string>()
      : await this.repository.pushMuted(input.userIds, input.category);
    const switches = await this.switches.forUsers(
      recipients.map((r) => r.id),
      input.category,
    );
    const key = (userId: string) =>
      input.dedupeKey ? `${input.dedupeKey}:${userId}` : undefined;
    const done = await this.repository.byDedupeKeys(
      input.dedupeKey ? recipients.map((r) => key(r.id)!) : [],
    );
    for (const recipient of recipients) {
      // Retry of a job that failed part-way (audit #3): recipients reached by
      // an earlier try keep their row; only deliveries it never attempted go out.
      const earlier = done.get(key(recipient.id) ?? '');
      if (earlier) {
        await this.deliver(recipient, input, earlier);
        continue;
      }
      const school = switches.get(recipient.id)!;
      const requested = (input.channels ?? ['PUSH']).filter(
        (channel) =>
          channel !== 'PUSH' || (!input.silent && !muted.has(recipient.id)),
      );
      const wanted = channelsFor(recipient, allowedChannels(requested, school));
      if (!school.IN_APP && wanted.length === 0) continue;
      const row = await this.repository.createWithDeliveries(
        recipient.id,
        input,
        wanted,
        school.IN_APP,
        key(recipient.id),
      );
      await this.deliver(recipient, input, row);
    }
  }

  private async deliver(
    recipient: Recipient,
    input: NotifyInput,
    row: NotificationWithDeliveries,
  ): Promise<void> {
    const message: ChannelMessage = {
      userId: recipient.id,
      title: input.title,
      body: input.body,
      // Category + event ids let the app open the right screen on tap.
      data: {
        ...primitiveData(input.data),
        category: input.category,
        notificationId: row.id,
      },
      email: recipient.email,
      phone: recipient.phone,
      deviceTokens: recipient.devices.map((device) => device.fcmToken),
    };
    for (const delivery of row.deliveries.filter(
      (d) => d.channel !== 'IN_APP' && d.status === 'PENDING',
    )) {
      await this.channels
        .get(delivery.channel)
        .send(message)
        .then(() => this.repository.markDelivery(delivery.id))
        .catch((error: Error) =>
          this.repository.markDelivery(delivery.id, error.message),
        );
    }
  }
}

/** FCM data values must be strings; nested objects are left out. */
function primitiveData(
  data: Record<string, unknown> | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (['string', 'number', 'boolean'].includes(typeof value))
      out[key] = String(value);
  }
  return out;
}
