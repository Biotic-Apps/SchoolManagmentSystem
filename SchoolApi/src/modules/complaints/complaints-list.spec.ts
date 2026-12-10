import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope } from '../../core/rbac/scope/scope';
import type { ComplaintAttachments } from './complaint-attachments';
import { ComplaintsService } from './complaints.service';

const parent: AuthUser = {
  id: 'parent-1',
  sessionId: 's',
  tokenVersion: 0,
  activeRole: 'PARENT',
  roles: ['PARENT'],
  permissions: new Set(['complaints.view']),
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
    complaint: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  };
  const attachments = { resolve: jest.fn().mockResolvedValue(new Map()) };
  const none = {} as never;
  const service = new ComplaintsService(
    prisma as unknown as PrismaService,
    none,
    none,
    none,
    attachments as unknown as ComplaintAttachments,
    none,
    none,
    none,
    none,
  );
  return { service, prisma };
}

describe('ComplaintsService.list for a selected child', () => {
  it("keeps the child's complaints and those about no child", async () => {
    const { service, prisma } = setup();
    await service.list(parent, guardianScope(), {
      page: 1,
      pageSize: 20,
      studentId: 'kid-1',
    });
    const [args] = prisma.complaint.findMany.mock.calls[0] as [
      { where: { AND: unknown[] } },
    ];
    expect(args.where.AND).toContainEqual({
      OR: [{ studentId: 'kid-1' }, { studentId: null }],
    });
  });

  it('is not found for a child of another family', async () => {
    const { service, prisma } = setup();
    await expect(
      service.list(parent, guardianScope(), {
        page: 1,
        pageSize: 20,
        studentId: 'kid-9',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(prisma.complaint.findMany).not.toHaveBeenCalled();
  });
});
