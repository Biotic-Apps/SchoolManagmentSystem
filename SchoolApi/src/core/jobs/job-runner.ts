import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '../common/errors/app-error';
import { toJson } from '../common/prisma-json';
import { PrismaService } from '../prisma/prisma.service';
import { JobProcessorRegistry } from './job-processor.registry';
import type { QueueName } from './queues';

export interface JobRunInput {
  queue: QueueName;
  name: string;
  data: unknown;
  driver: 'bullmq' | 'inline';
  attempt: number;
}

/**
 * Jobs whose input carries one-time secrets (reset codes, OTPs): their data is
 * never stored, so they cannot be retried from Settings > Support.
 */
const UNSTORED_JOB_DATA = new Set(['notifications/notifications.direct']);

/** Whether a job's input may be stored in job_runs (and so retried from Support). */
export function storesJobData(queue: string, name: string): boolean {
  return !UNSTORED_JOB_DATA.has(`${queue}/${name}`);
}

/**
 * Text stored on a failed run (shown in Settings > Support). Domain errors keep
 * their message; anything else (SQL, driver errors) is only logged, with its
 * class name kept as a hint for the support log search.
 */
export function jobRunErrorText(error: unknown): string {
  if (error instanceof AppError) return error.message;
  const kind = error instanceof Error ? error.name : 'Error';
  return `Unexpected error (${kind}). The details are in the server log.`;
}

/** Runs a processor and records the run in `job_runs` for visibility. */
@Injectable()
export class JobRunner {
  private readonly logger = new Logger(JobRunner.name);

  constructor(
    private readonly registry: JobProcessorRegistry,
    private readonly prisma: PrismaService,
  ) {}

  async run(input: JobRunInput): Promise<void> {
    const processor = this.registry.get(input.queue, input.name);
    const run = await this.prisma.jobRun.create({
      data: {
        queue: input.queue,
        name: input.name,
        driver: input.driver,
        attempt: input.attempt,
        data: storesJobData(input.queue, input.name)
          ? toJson(input.data ?? {})
          : undefined,
      },
    });
    try {
      await processor.process(input.data);
      await this.finish(run.id, 'COMPLETED');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Job ${input.queue}/${input.name} (run ${run.id}) failed: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      await this.finish(
        run.id,
        'FAILED',
        jobRunErrorText(error).slice(0, 2000),
      );
      throw error;
    }
  }

  private async finish(
    id: string,
    status: 'COMPLETED' | 'FAILED',
    error?: string,
  ): Promise<void> {
    await this.prisma.jobRun.update({
      where: { id },
      data: { status, error, finishedAt: new Date() },
    });
  }
}
