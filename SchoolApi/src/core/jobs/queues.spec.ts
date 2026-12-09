import { bullmqQueueFor, LONG_MAINTENANCE_QUEUE, QUEUES } from './queues';

describe('bullmqQueueFor', () => {
  it('moves backups and school deletion off the maintenance worker', () => {
    expect(
      bullmqQueueFor(QUEUES.MAINTENANCE, 'maintenance.backupNightly'),
    ).toBe(LONG_MAINTENANCE_QUEUE);
    expect(bullmqQueueFor(QUEUES.MAINTENANCE, 'schools.delete')).toBe(
      LONG_MAINTENANCE_QUEUE,
    );
  });

  it('keeps time-critical maintenance jobs and other queues where they are', () => {
    expect(bullmqQueueFor(QUEUES.MAINTENANCE, 'attendance.lock')).toBe(
      QUEUES.MAINTENANCE,
    );
    expect(bullmqQueueFor(QUEUES.NOTIFICATIONS, 'schools.delete')).toBe(
      QUEUES.NOTIFICATIONS,
    );
  });
});
