import { getQueueToken } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { JobScheduler, type ScheduledJob } from './job-scheduler';
import { bullmqQueueFor } from './queues';

@Injectable()
export class BullmqJobScheduler extends JobScheduler {
  constructor(private readonly moduleRef: ModuleRef) {
    super();
  }

  async schedule(job: ScheduledJob): Promise<void> {
    const target = bullmqQueueFor(job.queue, job.name);
    if (target !== job.queue) {
      // A scheduler stored in Redis on the old queue would keep firing there
      // too (audit #5 moved long jobs to their own queue): drop it.
      await this.queue(job.queue).removeJobScheduler(job.name);
    }
    await this.queue(target).upsertJobScheduler(
      job.name,
      { pattern: job.cron },
      { name: job.name, data: {} },
    );
  }

  private queue(name: string): Queue {
    return this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
  }
}
