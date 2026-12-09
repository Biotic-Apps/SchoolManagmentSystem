import type { PrismaService } from '../prisma/prisma.service';
import {
  OUTBOX_MAX_ATTEMPTS,
  OutboxService,
  SWEEP_BATCH,
} from './outbox.service';

function row(id: string, attempts = 0) {
  return {
    id,
    type: 'notifications.send',
    attempts,
    payload: { queue: 'notifications', data: { userIds: ['u1'] } },
  };
}

function setup(rows: ReturnType<typeof row>[], dispatchError?: Error) {
  const prisma = {
    domainEvent: {
      findMany: jest.fn().mockResolvedValue(rows),
      update: jest.fn(),
    },
    jobRun: { create: jest.fn() },
  };
  const jobs = {
    dispatch: dispatchError
      ? jest.fn().mockRejectedValue(dispatchError)
      : jest.fn().mockResolvedValue(undefined),
  };
  const service = new OutboxService(prisma as unknown as PrismaService, jobs);
  return { service, prisma, jobs };
}

describe('OutboxService.publish', () => {
  it('dispatches with the row id as job id and marks it DISPATCHED', async () => {
    const { service, prisma, jobs } = setup([row('e1')]);
    await service.publish(['e1']);
    expect(jobs.dispatch).toHaveBeenCalledWith(
      'notifications',
      'notifications.send',
      { userIds: ['u1'] },
      { jobId: 'outbox-e1' },
    );
    const [update] = prisma.domainEvent.update.mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(update.data.status).toBe('DISPATCHED');
  });

  it('keeps a failed row PENDING with one more attempt', async () => {
    const { service, prisma } = setup([row('e1', 2)], new Error('redis down'));
    await expect(service.publish(['e1'])).resolves.toBeUndefined();
    const [update] = prisma.domainEvent.update.mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(update.data).toEqual({
      attempts: { increment: 1 },
      lastError: 'redis down',
    });
    expect(prisma.jobRun.create).not.toHaveBeenCalled();
  });

  it('gives up at max attempts: FAILED row and a FAILED job run for Support', async () => {
    const { service, prisma } = setup(
      [row('e1', OUTBOX_MAX_ATTEMPTS - 1)],
      new Error('redis down'),
    );
    await service.publish(['e1']);
    const [update] = prisma.domainEvent.update.mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(update.data.status).toBe('FAILED');
    const [run] = prisma.jobRun.create.mock.calls[0] as [
      { data: Record<string, unknown> },
    ];
    expect(run.data).toMatchObject({
      queue: 'notifications',
      name: 'notifications.send',
      status: 'FAILED',
      data: { userIds: ['u1'] },
    });
  });
});

describe('OutboxService.sweep', () => {
  it('pages old PENDING rows by id in limited batches', async () => {
    const full = Array.from({ length: SWEEP_BATCH }, (_, i) => ({
      id: `e${String(i).padStart(3, '0')}`,
    }));
    const { service, prisma } = setup([]);
    const publish = jest.spyOn(service, 'publish').mockResolvedValue();
    prisma.domainEvent.findMany
      .mockResolvedValueOnce(full)
      .mockResolvedValueOnce(full);
    const tried = await service.sweep({ olderThanMs: 60_000, maxBatches: 2 });
    expect(tried).toBe(2 * SWEEP_BATCH);
    expect(publish).toHaveBeenCalledTimes(2);
    expect(prisma.domainEvent.findMany).toHaveBeenCalledTimes(2);
    const [second] = prisma.domainEvent.findMany.mock.calls[1] as [
      { where: { id?: unknown; status: string }; take: number },
    ];
    expect(second.where.status).toBe('PENDING');
    expect(second.where.id).toEqual({ gt: full[SWEEP_BATCH - 1].id });
    expect(second.take).toBe(SWEEP_BATCH);
  });

  it('stops when a batch is not full', async () => {
    const { service, prisma } = setup([]);
    jest.spyOn(service, 'publish').mockResolvedValue();
    prisma.domainEvent.findMany.mockResolvedValueOnce([{ id: 'e1' }]);
    expect(await service.sweep({ olderThanMs: 0, maxBatches: 5 })).toBe(1);
    expect(prisma.domainEvent.findMany).toHaveBeenCalledTimes(1);
  });
});
