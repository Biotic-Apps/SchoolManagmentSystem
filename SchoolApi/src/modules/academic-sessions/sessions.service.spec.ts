import { parseDate } from '../../core/common/dates';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { AuditService } from '../../core/audit/audit.service';
import type { Scope } from '../../core/rbac/scope/scope';
import { closeBlockerMessages, SessionsService } from './sessions.service';
import type { SessionsRepository } from './sessions.repository';

const session = (status: string) => ({
  id: 'sess-1',
  schoolId: 's1',
  branchId: 'b1',
  name: '2026-27',
  startDate: parseDate('2026-04-01'),
  endDate: parseDate('2027-03-31'),
  status,
  createdById: null,
  updatedById: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  _count: { terms: 2 },
});

const scope = {
  assertReadBranch: jest.fn(),
  assertManageBranch: jest.fn(),
} as unknown as Scope;
const principal = { id: 'u1', activeRole: 'PRINCIPAL' } as AuthUser;
const superAdmin = { id: 'u2', activeRole: 'SUPER_ADMIN' } as AuthUser;

function setup(status: string, repo: Partial<Record<string, jest.Mock>> = {}) {
  const repository = {
    findById: jest.fn().mockResolvedValue(session(status)),
    update: jest.fn((_id: string, data: { status?: string }) =>
      Promise.resolve({ ...session(status), ...data }),
    ),
    activeInBranch: jest.fn().mockResolvedValue(null),
    overlapping: jest.fn().mockResolvedValue(null),
    recordsOutside: jest.fn().mockResolvedValue({}),
    closeBlockers: jest.fn().mockResolvedValue({
      exams: [],
      pendingPromotions: 0,
      activeEnrollments: 0,
    }),
    ...repo,
  };
  const audit = { stage: jest.fn() };
  const service = new SessionsService(
    repository as unknown as SessionsRepository,
    audit as unknown as AuditService,
  );
  return { service, repository, audit };
}

describe('closeBlockerMessages', () => {
  it('is empty when the session is ready to close', () => {
    expect(
      closeBlockerMessages({
        exams: [],
        pendingPromotions: 0,
        activeEnrollments: 0,
      }),
    ).toEqual([]);
  });
});

describe('SessionsService close (audit #10)', () => {
  it('refuses while exams are unpublished or students undecided', async () => {
    const { service, repository } = setup('ACTIVE', {
      closeBlockers: jest.fn().mockResolvedValue({
        exams: [{ name: 'Final term', status: 'MARKS_OPEN' }],
        pendingPromotions: 3,
        activeEnrollments: 40,
      }),
    });
    await expect(service.close(principal, scope, 'sess-1')).rejects.toThrow(
      /results not published for Final term; 3 promotion decision\(s\) not applied; 40 student\(s\)/,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('closes when nothing blocks it', async () => {
    const { service } = setup('ACTIVE');
    await expect(
      service.close(principal, scope, 'sess-1'),
    ).resolves.toMatchObject({ status: 'CLOSED' });
  });
});

describe('SessionsService reopen (audit #10)', () => {
  it('is for super admins only', async () => {
    const { service } = setup('CLOSED');
    await expect(
      service.reopen(principal, scope, 'sess-1', {
        reason: 'Closed by mistake',
      }),
    ).rejects.toThrow('Only a super admin');
  });

  it('refuses when another session of the branch is active', async () => {
    const { service } = setup('CLOSED', {
      activeInBranch: jest.fn().mockResolvedValue({ name: '2027-28' }),
    });
    await expect(
      service.reopen(superAdmin, scope, 'sess-1', {
        reason: 'Closed by mistake',
      }),
    ).rejects.toThrow('2027-28 is active');
  });

  it('reactivates the session and audits the reason', async () => {
    const { service, audit } = setup('CLOSED');
    await expect(
      service.reopen(superAdmin, scope, 'sess-1', {
        reason: ' Closed by mistake ',
      }),
    ).resolves.toMatchObject({ status: 'ACTIVE' });
    expect(audit.stage).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'session.reopen',
        after: expect.objectContaining({
          reason: 'Closed by mistake',
        }) as unknown,
      }),
    );
  });
});

describe('SessionsService dates (audit #11)', () => {
  it('refuses dates overlapping another session of the branch', async () => {
    const { service } = setup('DRAFT', {
      overlapping: jest.fn().mockResolvedValue({ name: '2025-26' }),
    });
    await expect(
      service.update(principal, scope, 'sess-1', { startDate: '2026-03-01' }),
    ).rejects.toThrow('overlap session 2025-26');
  });

  it('refuses moving the dates past existing records', async () => {
    const { service } = setup('ACTIVE', {
      recordsOutside: jest
        .fn()
        .mockResolvedValue({ 'attendance registers': 12, terms: 1 }),
    });
    await expect(
      service.update(principal, scope, 'sess-1', { endDate: '2027-01-31' }),
    ).rejects.toThrow('12 attendance registers, 1 terms outside the session');
  });

  it('skips the date checks for a rename', async () => {
    const { service, repository } = setup('ACTIVE');
    await service.update(principal, scope, 'sess-1', { name: '2026/27' });
    expect(repository.overlapping).not.toHaveBeenCalled();
    expect(repository.recordsOutside).not.toHaveBeenCalled();
  });
});
