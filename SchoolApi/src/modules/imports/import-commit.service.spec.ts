import type { PrismaService } from '../../core/prisma/prisma.service';
import {
  ImportCommitService,
  INTERRUPTED_COMMIT,
  STALE_COMMIT_MS,
} from './import-commit.service';

describe('ImportCommitService.recoverStale (audit #12)', () => {
  const now = new Date('2026-12-09T10:00:00Z');
  const old = new Date(now.getTime() - STALE_COMMIT_MS - 1000);

  function setup(updated: number[]) {
    const prisma = {
      importBatch: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'ok', totals: { valid: 3, invalid: 0 }, updatedAt: old },
          { id: 'bad', totals: { valid: 2, invalid: 1 }, updatedAt: old },
        ]),
        updateMany: jest
          .fn()
          .mockImplementation(() =>
            Promise.resolve({ count: updated.shift() ?? 0 }),
          ),
      },
    };
    const none = {} as never;
    const service = new ImportCommitService(
      prisma as unknown as PrismaService,
      none,
      none,
      none,
      none,
    );
    return { service, prisma };
  }

  it('only looks at claims older than the transaction timeout', async () => {
    const { service, prisma } = setup([1, 1]);
    await service.recoverStale(now);
    expect(prisma.importBatch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'COMMITTING',
          updatedAt: { lt: new Date(now.getTime() - STALE_COMMIT_MS) },
        },
      }),
    );
  });

  it('puts stuck batches back to READY / INVALID so they can be committed again', async () => {
    const { service, prisma } = setup([1, 1]);
    await expect(service.recoverStale(now)).resolves.toBe(2);
    expect(prisma.importBatch.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'ok', status: 'COMMITTING', updatedAt: old },
      data: { status: 'READY', error: INTERRUPTED_COMMIT },
    });
    expect(prisma.importBatch.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'bad', status: 'COMMITTING', updatedAt: old },
      data: { status: 'INVALID', error: INTERRUPTED_COMMIT },
    });
  });

  it('does not count a batch whose commit finished meanwhile', async () => {
    const { service } = setup([0, 1]);
    await expect(service.recoverStale(now)).resolves.toBe(1);
  });
});
