import {
  Injectable,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import type { JobProcessor } from '../../../core/jobs/job-processor';
import { JobProcessorRegistry } from '../../../core/jobs/job-processor.registry';
import { JobScheduler } from '../../../core/jobs/job-scheduler';
import { QUEUES } from '../../../core/jobs/queues';
import { ImportCommitService } from '../import-commit.service';

export const RECOVER_STALE_IMPORTS_JOB = 'imports.recoverStale';

/**
 * Every 10 minutes: imports left in COMMITTING by a restart are put back so
 * they can be committed again (audit #12).
 */
@Injectable()
export class ImportStaleProcessor
  implements JobProcessor, OnModuleInit, OnApplicationBootstrap
{
  readonly queue = QUEUES.MAINTENANCE;
  readonly name = RECOVER_STALE_IMPORTS_JOB;

  constructor(
    private readonly registry: JobProcessorRegistry,
    private readonly scheduler: JobScheduler,
    private readonly commits: ImportCommitService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  onApplicationBootstrap(): Promise<void> {
    return this.scheduler.schedule({
      queue: this.queue,
      name: this.name,
      cron: '*/10 * * * *',
    });
  }

  async process(): Promise<void> {
    await this.commits.recoverStale();
  }
}
