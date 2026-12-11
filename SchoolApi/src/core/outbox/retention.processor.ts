import {
  Injectable,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import type { JobProcessor } from '../jobs/job-processor';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import { JobScheduler } from '../jobs/job-scheduler';
import { QUEUES } from '../jobs/queues';
import { PrismaService } from '../prisma/prisma.service';

export const RETENTION_JOB = 'maintenance.retention';

const DAY_MS = 86_400_000;
/** Dispatched outbox events and finished job runs are only kept this long. */
export const DONE_RETENTION_DAYS = 30;
/** Failed job runs stay longer so Settings › Support can still show them. */
export const FAILED_RETENTION_DAYS = 90;
const BATCH = 5_000;
const MAX_BATCHES = 20;

/**
 * Nightly clean-up of bookkeeping rows nothing reads after a while: DISPATCHED
 * `domain_events` and COMPLETED / FAILED `job_runs` (the outbox sweep alone adds
 * ~720 job runs a day). Deletes in bounded batches so one run never holds a
 * long lock. Pending/failed outbox events and running jobs are never touched.
 */
@Injectable()
export class RetentionProcessor
  implements JobProcessor, OnModuleInit, OnApplicationBootstrap
{
  readonly queue = QUEUES.MAINTENANCE;
  readonly name = RETENTION_JOB;

  constructor(
    private readonly registry: JobProcessorRegistry,
    private readonly scheduler: JobScheduler,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  onApplicationBootstrap(): Promise<void> {
    return this.scheduler.schedule({
      queue: this.queue,
      name: this.name,
      cron: '30 3 * * *',
    });
  }

  /**
   * The runner passes the job's data (`{}` for a scheduled run), never a date:
   * taking it as `now` made every nightly run fail with a TypeError (live QA M2).
   */
  async process(): Promise<void> {
    await this.purge(new Date());
  }

  async purge(now: Date): Promise<void> {
    const done = new Date(now.getTime() - DONE_RETENTION_DAYS * DAY_MS);
    const failed = new Date(now.getTime() - FAILED_RETENTION_DAYS * DAY_MS);
    await this.inBatches(async () => {
      const rows = await this.prisma.domainEvent.findMany({
        where: { status: 'DISPATCHED', dispatchedAt: { lt: done } },
        select: { id: true },
        take: BATCH,
      });
      if (rows.length === 0) return 0;
      const { count } = await this.prisma.domainEvent.deleteMany({
        where: { id: { in: rows.map((r) => r.id) } },
      });
      return count;
    });
    await this.inBatches(async () => {
      const rows = await this.prisma.jobRun.findMany({
        where: {
          OR: [
            { status: 'COMPLETED', startedAt: { lt: done } },
            { status: 'FAILED', startedAt: { lt: failed } },
          ],
        },
        select: { id: true },
        take: BATCH,
      });
      if (rows.length === 0) return 0;
      const { count } = await this.prisma.jobRun.deleteMany({
        where: { id: { in: rows.map((r) => r.id) } },
      });
      return count;
    });
  }

  private async inBatches(step: () => Promise<number>): Promise<void> {
    for (let i = 0; i < MAX_BATCHES; i++) {
      if ((await step()) < BATCH) return;
    }
  }
}
