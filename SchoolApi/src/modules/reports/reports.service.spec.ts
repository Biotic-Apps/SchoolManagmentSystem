import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { UrlSigner } from '../../core/files/url-signer';
import type { AsyncTask } from '../../generated/prisma/client';
import type { AsyncTaskService } from '../tasks/async-task.service';
import type { ReportScopeService } from './report-scope.service';
import { ReportsService } from './reports.service';

const USER = { id: 'u1', activeRole: 'PRINCIPAL' } as AuthUser;

function task(overrides: Partial<AsyncTask>): AsyncTask {
  return {
    id: 'job-1',
    schoolId: 's1',
    branchId: 'b1',
    kind: 'reports/reports.generate',
    params: { key: 'attendance.monthly', month: '2026-11' },
    format: 'PDF',
    status: 'COMPLETED',
    fileId: 'f1',
    result: { count: 12 },
    error: null,
    requestedById: 'u1',
    activeRole: 'PRINCIPAL',
    startedAt: null,
    finishedAt: null,
    createdAt: new Date('2026-12-08T08:00:00Z'),
    ...overrides,
  };
}

function setup(rows: AsyncTask[]) {
  const tasks = { listOwn: jest.fn().mockResolvedValue(rows) };
  const signer = {
    sign: jest.fn((id: string) => ({ url: `/files/${id}/content?sig=x` })),
  };
  const service = new ReportsService(
    tasks as unknown as AsyncTaskService,
    {} as ReportScopeService,
    signer as unknown as UrlSigner,
    {} as AuditService,
  );
  return { service, tasks };
}

describe('ReportsService.recent', () => {
  it("lists only the caller's own report jobs, newest first", async () => {
    const { service, tasks } = setup([
      task({}),
      task({
        id: 'job-2',
        status: 'PENDING',
        fileId: null,
        result: null,
        format: 'CSV',
      }),
    ]);
    const list = await service.recent(USER, 5);
    expect(tasks.listOwn).toHaveBeenCalledWith(
      'u1',
      'reports/reports.generate',
      5,
    );
    expect(list).toEqual([
      {
        jobId: 'job-1',
        key: 'attendance.monthly',
        name: 'Monthly student attendance',
        period: 'Nov 2026',
        format: 'PDF',
        startedAt: '2026-12-08T08:00:00.000Z',
        status: 'DONE',
        fileUrl: '/files/f1/content?sig=x',
        count: 12,
      },
      {
        jobId: 'job-2',
        key: 'attendance.monthly',
        name: 'Monthly student attendance',
        period: 'Nov 2026',
        format: 'CSV',
        startedAt: '2026-12-08T08:00:00.000Z',
        status: 'QUEUED',
        fileUrl: null,
      },
    ]);
  });

  it('copes with a job whose report key is unknown', async () => {
    const { service } = setup([task({ params: {} })]);
    const [row] = await service.recent(USER);
    expect(row).toMatchObject({ key: '', name: 'Report', period: null });
  });
});
