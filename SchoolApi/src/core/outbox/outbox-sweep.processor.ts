import {
  Injectable,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import type { JobProcessor } from '../jobs/job-processor';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import { JobScheduler } from '../jobs/job-scheduler';
import { QUEUES } from '../jobs/queues';
import { OutboxService } from './outbox.service';

export const OUTBOX_SWEEP_JOB = 'maintenance.outboxSweep';

/**
 * Every 2 minutes: re-publishes outbox rows still PENDING a minute after they
 * were written (Redis was down at commit, or the process died before
 * publishing). Before this a missed welcome/ID-card/notification job waited
 * for the next API restart (audit academics-ops #2).
 */
@Injectable()
export class OutboxSweepProcessor
  implements JobProcessor, OnModuleInit, OnApplicationBootstrap
{
  readonly queue = QUEUES.MAINTENANCE;
  readonly name = OUTBOX_SWEEP_JOB;

  constructor(
    private readonly registry: JobProcessorRegistry,
    private readonly scheduler: JobScheduler,
    private readonly outbox: OutboxService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  onApplicationBootstrap(): Promise<void> {
    return this.scheduler.schedule({
      queue: this.queue,
      name: this.name,
      cron: '*/2 * * * *',
    });
  }

  async process(): Promise<void> {
    await this.outbox.sweep({ olderThanMs: 60_000, maxBatches: 10 });
  }
}
