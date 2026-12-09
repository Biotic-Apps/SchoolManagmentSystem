import type { Prisma } from '../../generated/prisma/client';
import type { OutboxService } from '../outbox/outbox.service';
import type { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from './notification.service';

const input = {
  userIds: ['u1', 'u1', 'u2'],
  category: 'RESULT',
  title: 'Results published',
  body: 'Term 1',
};

function setup(dispatchError?: Error) {
  const jobs = {
    dispatch: dispatchError
      ? jest.fn().mockRejectedValue(dispatchError)
      : jest.fn().mockResolvedValue(undefined),
  };
  const outbox = {
    add: jest.fn().mockResolvedValue('outbox-1'),
    publish: jest.fn().mockResolvedValue(undefined),
    publishSoon: jest.fn(),
  };
  const prisma = {};
  const service = new NotificationService(
    jobs,
    outbox as unknown as OutboxService,
    prisma as unknown as PrismaService,
  );
  return { service, jobs, outbox, prisma };
}

describe('NotificationService', () => {
  it('enqueues one send job with unique recipients and a dedupe key', async () => {
    const { service, jobs, outbox } = setup();
    await service.notify(input);
    const [, , data] = jobs.dispatch.mock.calls[0] as [
      string,
      string,
      { userIds: string[]; dedupeKey: string },
    ];
    expect(data.userIds).toEqual(['u1', 'u2']);
    expect(data.dedupeKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(outbox.add).not.toHaveBeenCalled();
  });

  it('keeps the job in the outbox and does not throw when the queue is down', async () => {
    const { service, outbox, prisma } = setup(new Error('ECONNREFUSED'));
    await expect(service.notify(input)).resolves.toBeUndefined();
    expect(outbox.add).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        queue: 'notifications',
        name: 'notifications.send',
      }),
    );
  });

  it('does not throw even when the outbox write fails too', async () => {
    const { service, outbox } = setup(new Error('ECONNREFUSED'));
    outbox.add.mockRejectedValue(new Error('db down'));
    await expect(service.notify(input)).resolves.toBeUndefined();
  });

  it('notifyInTx writes to the outbox of the transaction and publishes after commit', async () => {
    const { service, jobs, outbox } = setup();
    const tx = {} as Prisma.TransactionClient;
    await expect(service.notifyInTx(tx, input)).resolves.toBe('outbox-1');
    expect(outbox.add).toHaveBeenCalledWith(tx, expect.anything());
    expect(outbox.publishSoon).toHaveBeenCalledWith('outbox-1');
    expect(jobs.dispatch).not.toHaveBeenCalled();
  });

  it('stages nothing without recipients', async () => {
    const { service, outbox } = setup();
    const tx = {} as Prisma.TransactionClient;
    await expect(
      service.stage(tx, { ...input, userIds: [] }),
    ).resolves.toBeNull();
    expect(outbox.add).not.toHaveBeenCalled();
    await service.publish([null]);
    expect(outbox.publish).toHaveBeenCalledWith([]);
  });
});
