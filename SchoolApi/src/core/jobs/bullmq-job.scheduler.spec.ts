import { getQueueToken } from '@nestjs/bullmq';
import type { ModuleRef } from '@nestjs/core';
import { BullmqJobScheduler } from './bullmq-job.scheduler';
import { LONG_MAINTENANCE_QUEUE, QUEUES } from './queues';

function setup() {
  const queues = new Map(
    [QUEUES.MAINTENANCE, LONG_MAINTENANCE_QUEUE].map((name) => [
      getQueueToken(name),
      { upsertJobScheduler: jest.fn(), removeJobScheduler: jest.fn() },
    ]),
  );
  const moduleRef = { get: (token: string) => queues.get(token) };
  const scheduler = new BullmqJobScheduler(moduleRef as unknown as ModuleRef);
  return {
    scheduler,
    maintenance: queues.get(getQueueToken(QUEUES.MAINTENANCE))!,
    long: queues.get(getQueueToken(LONG_MAINTENANCE_QUEUE))!,
  };
}

describe('BullmqJobScheduler', () => {
  it('schedules a long job on its own queue and drops the old scheduler', async () => {
    const { scheduler, maintenance, long } = setup();
    await scheduler.schedule({
      queue: QUEUES.MAINTENANCE,
      name: 'maintenance.backupNightly',
      cron: '0 2 * * *',
    });
    expect(maintenance.removeJobScheduler).toHaveBeenCalledWith(
      'maintenance.backupNightly',
    );
    expect(long.upsertJobScheduler).toHaveBeenCalled();
    expect(maintenance.upsertJobScheduler).not.toHaveBeenCalled();
  });

  it('keeps other maintenance jobs on the maintenance queue', async () => {
    const { scheduler, maintenance, long } = setup();
    await scheduler.schedule({
      queue: QUEUES.MAINTENANCE,
      name: 'attendance.lock',
      cron: '*/5 * * * *',
    });
    expect(maintenance.upsertJobScheduler).toHaveBeenCalled();
    expect(maintenance.removeJobScheduler).not.toHaveBeenCalled();
    expect(long.upsertJobScheduler).not.toHaveBeenCalled();
  });
});
