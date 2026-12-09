import { getQueueToken } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { type DispatchOptions, JobDispatcher } from './job-dispatcher';
import { bullmqQueueFor, type QueueName } from './queues';

@Injectable()
export class BullmqJobDispatcher extends JobDispatcher {
  constructor(private readonly moduleRef: ModuleRef) {
    super();
  }

  async dispatch<T>(
    queue: QueueName,
    name: string,
    data: T,
    opts?: DispatchOptions,
  ): Promise<void> {
    const target = this.moduleRef.get<Queue>(
      getQueueToken(bullmqQueueFor(queue, name)),
      { strict: false },
    );
    await target.add(name, data, opts?.jobId ? { jobId: opts.jobId } : {});
  }
}
