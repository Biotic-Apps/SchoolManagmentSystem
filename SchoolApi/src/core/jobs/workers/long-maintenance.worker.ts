import { Processor } from '@nestjs/bullmq';
import { JobRunner } from '../job-runner';
import { LONG_MAINTENANCE_QUEUE, QUEUES } from '../queues';
import { QueueWorker } from './queue-worker';

/** Backups, restore checks, school deletion: off the time-critical maintenance worker (audit #5). */
@Processor(LONG_MAINTENANCE_QUEUE)
export class LongMaintenanceWorker extends QueueWorker {
  constructor(runner: JobRunner) {
    super(runner, QUEUES.MAINTENANCE);
  }
}
