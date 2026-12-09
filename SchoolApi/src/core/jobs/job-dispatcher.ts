import type { QueueName } from './queues';

export interface DispatchOptions {
  /**
   * Deterministic BullMQ job id: a second dispatch with the same id is
   * ignored while the first job is kept (the outbox passes its row id so a
   * re-publish never enqueues twice). The inline driver ignores it.
   */
  jobId?: string;
}

/** Enqueues background work; implemented by BullMQ or the inline driver. */
export abstract class JobDispatcher {
  abstract dispatch<T>(
    queue: QueueName,
    name: string,
    data: T,
    opts?: DispatchOptions,
  ): Promise<void>;
}
