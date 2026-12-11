import { RetentionProcessor } from './retention.processor';

function setup(eventIds: string[], runIds: string[]) {
  const prisma = {
    domainEvent: {
      findMany: jest
        .fn()
        .mockResolvedValueOnce(eventIds.map((id) => ({ id })))
        .mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: eventIds.length }),
    },
    jobRun: {
      findMany: jest
        .fn()
        .mockResolvedValueOnce(runIds.map((id) => ({ id })))
        .mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: runIds.length }),
    },
  };
  const processor = new RetentionProcessor(
    { register: jest.fn() } as never,
    { schedule: jest.fn() },
    prisma as never,
  );
  return { processor, prisma };
}

describe('RetentionProcessor', () => {
  it('deletes only dispatched events and finished job runs past retention', async () => {
    const { processor, prisma } = setup(['e1'], ['r1', 'r2']);
    await processor.purge(new Date('2026-12-09T00:00:00Z'));

    const [[eventQuery]] = prisma.domainEvent.findMany.mock.calls as [
      [{ where: { status: string; dispatchedAt: { lt: Date } } }],
    ];
    expect(eventQuery.where.status).toBe('DISPATCHED');
    expect(eventQuery.where.dispatchedAt.lt.toISOString()).toBe(
      '2026-11-09T00:00:00.000Z',
    );
    const [[runQuery]] = prisma.jobRun.findMany.mock.calls as [
      [{ where: { OR: { status: string }[] } }],
    ];
    expect(runQuery.where.OR.map((o) => o.status)).toEqual([
      'COMPLETED',
      'FAILED',
    ]);
    expect(prisma.domainEvent.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.jobRun.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('runs with the scheduled job data the runner passes', async () => {
    const { processor, prisma } = setup([], []);
    // JobRunner calls process(job.data); a scheduled run's data is `{}`.
    await (processor as { process(data: unknown): Promise<void> }).process({});
    expect(prisma.domainEvent.findMany).toHaveBeenCalled();
  });

  it('does nothing when there is nothing old', async () => {
    const { processor, prisma } = setup([], []);
    await processor.process();
    expect(prisma.domainEvent.deleteMany).not.toHaveBeenCalled();
    expect(prisma.jobRun.deleteMany).not.toHaveBeenCalled();
  });
});
