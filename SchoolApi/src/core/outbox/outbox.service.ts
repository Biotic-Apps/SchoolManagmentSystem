import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { toJson } from '../common/prisma-json';
import { JobDispatcher } from '../jobs/job-dispatcher';
import { storesJobData } from '../jobs/job-runner';
import type { QueueName } from '../jobs/queues';
import { PrismaService } from '../prisma/prisma.service';

export interface OutboxJob {
  queue: QueueName;
  name: string;
  data: unknown;
  aggregateType: string;
  aggregateId: string;
}

interface StoredJob {
  queue: QueueName;
  data: unknown;
}

export interface SweepOptions {
  /** Only rows at least this old (ms): younger ones are still being published by their request. */
  olderThanMs: number;
  /** Batches of SWEEP_BATCH rows per sweep; the rest waits for the next run. */
  maxBatches: number;
}

/** Failed dispatches before a row is given up as FAILED (audit academics-ops #2). */
export const OUTBOX_MAX_ATTEMPTS = 10;
export const SWEEP_BATCH = 100;
/** Retries of `publishSoon`: the caller's transaction commits some time after the row is written. */
const PUBLISH_SOON_DELAYS_MS = [250, 2_000, 10_000];

/**
 * Transactional outbox (databaseManagement.md §5): jobs are written inside the
 * business transaction and enqueued only after it commits. Rows a crash or a
 * Redis outage left PENDING are re-sent by the periodic sweep
 * (OutboxSweepProcessor) and, batched, at boot.
 */
@Injectable()
export class OutboxService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OutboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobDispatcher,
  ) {}

  async add(tx: Prisma.TransactionClient, job: OutboxJob): Promise<string> {
    const row = await tx.domainEvent.create({
      data: {
        type: job.name,
        aggregateType: job.aggregateType,
        aggregateId: job.aggregateId,
        payload: toJson({ queue: job.queue, data: job.data }),
      },
    });
    return row.id;
  }

  /** Call after commit with the ids returned by `add`. Never throws for a failed dispatch. */
  async publish(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const rows = await this.prisma.domainEvent.findMany({
      where: { id: { in: ids }, status: 'PENDING' },
    });
    for (const row of rows) {
      const stored = row.payload as unknown as StoredJob;
      try {
        // Row id as BullMQ job id: a sweep racing the request's own publish
        // cannot enqueue the job twice.
        await this.jobs.dispatch(stored.queue, row.type, stored.data, {
          jobId: `outbox-${row.id}`,
        });
        await this.prisma.domainEvent.update({
          where: { id: row.id },
          data: { status: 'DISPATCHED', dispatchedAt: new Date() },
        });
      } catch (error) {
        await this.dispatchFailed(row, stored, error);
      }
    }
  }

  /**
   * For rows written inside a transaction the caller does not own (so it
   * cannot publish after commit): tries a few times shortly after; until the
   * transaction commits the row is invisible and the try is a no-op. A row
   * still pending afterwards is left to the sweep.
   */
  publishSoon(id: string): void {
    for (const delay of PUBLISH_SOON_DELAYS_MS) {
      setTimeout(() => {
        this.publish([id]).catch((error: unknown) =>
          this.logger.error(`Outbox ${id} publish failed`, error),
        );
      }, delay).unref();
    }
  }

  /**
   * Re-publishes PENDING rows older than `olderThanMs`, oldest first, in
   * batches (audit academics-ops #2). Returns the number of rows tried.
   */
  async sweep(options: SweepOptions): Promise<number> {
    const cutoff = new Date(Date.now() - options.olderThanMs);
    let afterId: string | undefined;
    let tried = 0;
    for (let batch = 0; batch < options.maxBatches; batch++) {
      // uuid v7 ids are time ordered: paging by id never re-reads a row that
      // failed again in this sweep.
      const rows = await this.prisma.domainEvent.findMany({
        where: {
          status: 'PENDING',
          occurredAt: { lte: cutoff },
          ...(afterId && { id: { gt: afterId } }),
        },
        orderBy: { id: 'asc' },
        take: SWEEP_BATCH,
        select: { id: true },
      });
      if (rows.length === 0) break;
      await this.publish(rows.map((row) => row.id));
      tried += rows.length;
      afterId = rows[rows.length - 1].id;
      if (rows.length < SWEEP_BATCH) break;
    }
    return tried;
  }

  /** Re-sends events left pending by a crash between commit and dispatch (batched; the cron does the rest). */
  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.sweep({ olderThanMs: 0, maxBatches: 5 }).catch(
      (error: unknown) => this.logger.error('Outbox boot sweep failed', error),
    );
  }

  /**
   * Counts the failed try; at OUTBOX_MAX_ATTEMPTS the row becomes FAILED and
   * a FAILED job run is recorded so it shows (and can be retried) in
   * Settings › Support.
   */
  private async dispatchFailed(
    row: { id: string; type: string; attempts: number },
    stored: StoredJob,
    error: unknown,
  ): Promise<void> {
    const message = (
      error instanceof Error ? error.message : String(error)
    ).slice(0, 500);
    this.logger.error(`Outbox ${row.id} not dispatched: ${message}`);
    const givenUp = row.attempts + 1 >= OUTBOX_MAX_ATTEMPTS;
    try {
      await this.prisma.domainEvent.update({
        where: { id: row.id },
        data: {
          attempts: { increment: 1 },
          lastError: message,
          ...(givenUp && { status: 'FAILED' }),
        },
      });
      if (!givenUp) return;
      await this.prisma.jobRun.create({
        data: {
          queue: stored.queue,
          name: row.type,
          driver: 'outbox',
          status: 'FAILED',
          attempt: row.attempts + 1,
          error: `Could not be queued after ${OUTBOX_MAX_ATTEMPTS} attempts (outbox ${row.id}): ${message}`,
          data: storesJobData(stored.queue, row.type)
            ? toJson(stored.data ?? {})
            : undefined,
          finishedAt: new Date(),
        },
      });
    } catch (dbError) {
      this.logger.error(`Outbox ${row.id} failure not recorded`, dbError);
    }
  }
}
