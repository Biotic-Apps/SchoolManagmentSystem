import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import { ComplaintActionsService } from './complaint-actions.service';
import { assignableUserWhere } from './complaint-assignee';
import type { ComplaintAttachments } from './complaint-attachments';
import type { ComplaintEscalationService } from './complaint-escalation.service';
import type { ComplaintNotifier } from './complaint-notifier';
import type { ComplaintRouterService } from './complaint-router.service';

const PRINCIPAL = { id: 'p1', activeRole: 'PRINCIPAL' } as AuthUser;
const SCOPE = {
  guardian: null,
  sectionLimited: false,
  canManageBranch: () => true,
  canManageSchool: () => true,
} as unknown as Scope;

function setup(
  row: { status: string; assigneeId: string | null },
  assignee: { id: string; name: string } | null = { id: 't1', name: 'Teacher' },
) {
  const complaint = {
    id: 'c1',
    schoolId: 'sc',
    branchId: 'b',
    complainantId: 'parent',
    againstUserId: null,
    ...row,
  };
  const tx = {
    complaint: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(complaint),
      findUnique: jest.fn().mockResolvedValue(complaint),
    },
    complaintUpdate: { create: jest.fn().mockResolvedValue({ id: 'u' }) },
  };
  const prisma = {
    complaint: { findUnique: jest.fn().mockResolvedValue(complaint) },
    user: {
      findFirst: jest.fn().mockResolvedValue(assignee),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const notifier = {
    statusChanged: jest.fn(),
    assigned: jest.fn(),
  };
  const attachments = { link: jest.fn(), attach: jest.fn() };
  const service = new ComplaintActionsService(
    prisma as unknown as PrismaService,
    {} as ComplaintRouterService,
    {} as ComplaintEscalationService,
    attachments as unknown as ComplaintAttachments,
    notifier as unknown as ComplaintNotifier,
    { stage: jest.fn() } as unknown as AuditService,
  );
  return { service, notifier, prisma };
}

describe('ComplaintActionsService.assign', () => {
  it('does nothing when the complaint is already assigned to that person', async () => {
    const { service, notifier, prisma } = setup({
      status: 'ASSIGNED',
      assigneeId: 't1',
    });
    await service.assign(PRINCIPAL, SCOPE, 'c1', { assigneeUserId: 't1' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(notifier.assigned).not.toHaveBeenCalled();
    expect(notifier.statusChanged).not.toHaveBeenCalled();
  });

  it('notifies a new assignee', async () => {
    const { service, notifier } = setup({
      status: 'SUBMITTED',
      assigneeId: null,
    });
    await service.assign(PRINCIPAL, SCOPE, 'c1', { assigneeUserId: 't1' });
    expect(notifier.assigned).toHaveBeenCalledWith(
      expect.anything(),
      't1',
      'p1',
    );
  });

  it('looks the assignee up only among staff of the complaint school/branch', async () => {
    const { service, prisma } = setup({
      status: 'SUBMITTED',
      assigneeId: null,
    });
    await service.assign(PRINCIPAL, SCOPE, 'c1', { assigneeUserId: 't1' });
    const where = (
      prisma.user.findFirst.mock.calls[0] as [{ where: unknown }]
    )[0].where;
    expect(where).toEqual(
      assignableUserWhere(
        't1',
        { schoolId: 'sc', branchId: 'b' },
        expect.any(Date) as Date,
      ),
    );
  });

  it('refuses a user who is not assignable (a parent of another family, another school) as 404', async () => {
    const { service, notifier, prisma } = setup(
      { status: 'SUBMITTED', assigneeId: null },
      null,
    );
    await expect(
      service.assign(PRINCIPAL, SCOPE, 'c1', { assigneeUserId: 'parent5' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(notifier.assigned).not.toHaveBeenCalled();
  });
});

describe('assignableUserWhere', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const coverage = (where: ReturnType<typeof assignableUserWhere>) => {
    const some = (where.roleAssignments as { some: Record<string, unknown> })
      .some;
    return (some.AND as { OR: unknown[] }[])[1].OR;
  };

  it('requires an active staff role with complaints.view, never a parent role', () => {
    const where = assignableUserWhere(
      'u',
      { schoolId: 's', branchId: 'b' },
      now,
    );
    expect(where).toMatchObject({ id: 'u', status: 'ACTIVE' });
    const some = (where.roleAssignments as { some: Record<string, unknown> })
      .some;
    expect(some.revokedAt).toBeNull();
    expect(some.role).toEqual({
      status: 'ACTIVE',
      key: { not: 'PARENT' },
      permissions: { some: { permissionKey: 'complaints.view' } },
    });
  });

  it('covers global, the school, or the complaint branch only (no guardian/self scopes)', () => {
    const list = coverage(
      assignableUserWhere('u', { schoolId: 's', branchId: 'b' }, now),
    );
    expect(list).toEqual([
      { scopeType: 'GLOBAL' },
      { scopeType: 'SCHOOL', schoolId: 's' },
      {
        scopeType: { in: ['BRANCH', 'SECTION', 'SUBJECT_SECTION'] },
        schoolId: 's',
        branchId: 'b',
      },
    ]);
    expect(JSON.stringify(list)).not.toContain('GUARDIAN');
  });

  it('a school-level complaint accepts staff of any branch of that school', () => {
    const list = coverage(
      assignableUserWhere('u', { schoolId: 's', branchId: null }, now),
    );
    expect(list[2]).toEqual({
      scopeType: { in: ['BRANCH', 'SECTION', 'SUBJECT_SECTION'] },
      schoolId: 's',
    });
  });
});
