import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import type { AttachmentsService } from './attachments.service';
import { childNoticeWhere } from './notice-child-filter';
import type { NoticeTargetService } from './notice-target.service';
import { NoticesService } from './notices.service';

const parent: AuthUser = {
  id: 'parent-1',
  sessionId: 's',
  tokenVersion: 0,
  activeRole: 'PARENT',
  roles: ['PARENT'],
  permissions: new Set(['notices.view']),
  assignments: [],
};

const guardianScope = () =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: [],
    memberSchoolIds: ['school'],
    memberBranchIds: ['branch'],
    guardian: true,
    studentIds: ['kid-1'],
  });

function setup() {
  const prisma = {
    notice: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    enrollment: {
      findFirst: jest.fn().mockResolvedValue({
        schoolId: 'school',
        branchId: 'branch',
        sectionId: 'grade-2-a',
        section: { classId: 'grade-2' },
      }),
    },
    guardian: { findMany: jest.fn().mockResolvedValue([{ id: 'g1' }]) },
  };
  const attachments = {
    describe: jest.fn().mockResolvedValue(new Map()),
    pick: jest.fn().mockReturnValue([]),
  };
  const service = new NoticesService(
    prisma as unknown as PrismaService,
    {} as NoticeTargetService,
    attachments as unknown as AttachmentsService,
    {} as AuditService,
  );
  return { service, prisma };
}

describe('NoticesService.list for a selected child', () => {
  it("narrows the parent's notices to the child's school, branch, class and section", async () => {
    const { service, prisma } = setup();
    await service.list(parent, guardianScope(), {
      status: 'PUBLISHED',
      studentId: 'kid-1',
    } as never);
    const [args] = prisma.notice.findMany.mock.calls[0] as [
      { where: { AND: unknown[] } },
    ];
    expect(args.where.AND).toHaveLength(2);
    expect(args.where.AND[1]).toEqual(
      childNoticeWhere(
        {
          schoolId: 'school',
          branchId: 'branch',
          classId: 'grade-2',
          sectionId: 'grade-2-a',
        },
        ['g1'],
      ),
    );
    expect(prisma.notice.count).toHaveBeenCalledWith({ where: args.where });
  });

  it('is not found for a child of another family', async () => {
    const { service, prisma } = setup();
    await expect(
      service.list(parent, guardianScope(), { studentId: 'kid-9' } as never),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(prisma.notice.findMany).not.toHaveBeenCalled();
  });

  it('lists every addressed notice when no child is given', async () => {
    const { service, prisma } = setup();
    await service.list(parent, guardianScope(), {} as never);
    expect(prisma.enrollment.findFirst).not.toHaveBeenCalled();
  });
});
