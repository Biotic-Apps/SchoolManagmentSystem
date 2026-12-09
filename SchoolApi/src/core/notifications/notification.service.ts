import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { JobDispatcher } from '../jobs/job-dispatcher';
import { QUEUES } from '../jobs/queues';
import { OutboxService, type OutboxJob } from '../outbox/outbox.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  NOTIFICATION_JOBS,
  type DirectMessageInput,
  type NotifyInput,
} from './notification-jobs';

/** Entry point for other modules; all work happens in background jobs. */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly jobs: JobDispatcher,
    private readonly outbox: OutboxService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Enqueues at once. Never throws (audit academics-ops #4): callers notify
   * after their change committed, so a queue outage must not turn a saved
   * change into a 500. An undeliverable job is kept in the outbox instead
   * and re-sent by the outbox sweep.
   */
  async notify(input: NotifyInput): Promise<void> {
    const job = this.sendJob(input);
    if (!job) return;
    try {
      await this.jobs.dispatch(job.queue, job.name, job.data);
    } catch (error) {
      this.logger.error(
        `Notification "${input.category}" not queued, kept in the outbox`,
        error,
      );
      await this.outbox
        .add(this.prisma, job)
        .catch((outboxError: unknown) =>
          this.logger.error(
            `Notification "${input.category}" lost: outbox write failed`,
            outboxError,
          ),
        );
    }
  }

  /**
   * Notification that belongs to a transaction: stored in its outbox and only
   * sent once it commits (nothing is sent if it rolls back). Published
   * shortly after commit, else by the outbox sweep. Returns the outbox id
   * (null when there is no recipient) for callers that publish themselves.
   */
  async notifyInTx(
    tx: Prisma.TransactionClient,
    input: NotifyInput,
  ): Promise<string | null> {
    const id = await this.stage(tx, input);
    if (id) this.outbox.publishSoon(id);
    return id;
  }

  /**
   * Like notifyInTx for a caller that owns the transaction: nothing is
   * published until it passes the returned id to `publish` after commit.
   */
  async stage(
    tx: Prisma.TransactionClient,
    input: NotifyInput,
  ): Promise<string | null> {
    const job = this.sendJob(input);
    return job ? this.outbox.add(tx, job) : null;
  }

  /** After commit: sends staged notifications; never throws (the sweep retries). */
  async publish(ids: (string | null)[]): Promise<void> {
    const pending = ids.filter((id): id is string => id !== null);
    await this.outbox
      .publish(pending)
      .catch((error: unknown) =>
        this.logger.error('Staged notifications not published', error),
      );
  }

  sendDirect(input: DirectMessageInput): Promise<void> {
    return this.jobs.dispatch(
      QUEUES.NOTIFICATIONS,
      NOTIFICATION_JOBS.DIRECT,
      input,
    );
  }

  private sendJob(input: NotifyInput): OutboxJob | null {
    const userIds = [...new Set(input.userIds)];
    if (userIds.length === 0) return null;
    // Fixed per notification (it travels with the job data through retries
    // and outbox re-publishes), so a retry never reaches anyone twice.
    const dedupeKey = input.dedupeKey ?? randomUUID();
    return {
      queue: QUEUES.NOTIFICATIONS,
      name: NOTIFICATION_JOBS.SEND,
      data: { ...input, userIds, dedupeKey },
      aggregateType: 'Notification',
      aggregateId: dedupeKey,
    };
  }
}
