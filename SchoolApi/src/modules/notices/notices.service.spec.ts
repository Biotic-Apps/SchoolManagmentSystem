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
    guardian: {
      findMany: jest.fn().mockResolvedValue([{ id: 'g1', schoolId: 'school' }]),
    },
    roleAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    section: { findMany: jest.fn().mockResolvedValue([]) },
    studentGuardian: { findMany: jest.fn().mockResolvedValue([]) },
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

describe('NoticesService.remove', () => {
  const author: AuthUser = { ...parent, id: 'author', activeRole: 'TEACHER' };

  function removeSetup(row: { authorId: string; status: string }) {
    const prisma = {
      notice: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'n1',
          schoolId: 'school',
          branchId: 'branch',
          title: 'Trip',
          ...row,
        }),
        delete: jest.fn().mockResolvedValue({}),
      },
    };
    const audit = { stage: jest.fn() };
    const service = new NoticesService(
      prisma as unknown as PrismaService,
      {} as NoticeTargetService,
      {} as AttachmentsService,
      audit as unknown as AuditService,
    );
    return { service, prisma, audit };
  }

  const codeOf = (promise: Promise<unknown>) =>
    promise.then(
      () => 'ok',
      (error: { code?: string }) => error.code,
    );

  it("deletes the author's own draft and audits it", async () => {
    const { service, prisma, audit } = removeSetup({
      authorId: 'author',
      status: 'DRAFT',
    });
    await expect(service.remove(author, 'n1')).resolves.toEqual({ ok: true });
    expect(prisma.notice.delete).toHaveBeenCalledWith({ where: { id: 'n1' } });
    expect(audit.stage).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'notice.delete', entityId: 'n1' }),
    );
  });

  it("refuses someone else's draft", async () => {
    const { service, prisma } = removeSetup({
      authorId: 'other',
      status: 'DRAFT',
    });
    expect(await codeOf(service.remove(author, 'n1'))).toBe('FORBIDDEN');
    expect(prisma.notice.delete).not.toHaveBeenCalled();
  });

  it('refuses a notice that was sent', async () => {
    const { service, prisma } = removeSetup({
      authorId: 'author',
      status: 'PUBLISHED',
    });
    expect(await codeOf(service.remove(author, 'n1'))).toBe('CONFLICT');
    expect(prisma.notice.delete).not.toHaveBeenCalled();
  });
});

describe('NoticesService for a parent who joined the audience after publishing', () => {
  // The child was admitted to 5-A after the 5-A notice went out: no recipient row.
  const child = {
    student: {
      enrollments: [
        {
          schoolId: 'school',
          branchId: 'branch',
          sectionId: '5-a',
          section: { classId: '5' },
        },
      ],
    },
  };
  const row = {
    id: 'n1',
    schoolId: 'school',
    branchId: 'branch',
    title: 'Trip',
    body: 'Museum trip on Monday',
    audience: { sectionIds: ['5-a'] },
    attachmentFileIds: [],
    expiresOn: null,
    pinned: false,
    status: 'PUBLISHED',
    authorId: 'teacher',
    author: { id: 'teacher', name: 'Teacher' },
    publishedAt: new Date(),
    createdAt: new Date(),
    recipients: [],
  };

  function lateSetup(enrolled = true) {
    const { prisma } = setup();
    prisma.studentGuardian.findMany.mockResolvedValue(enrolled ? [child] : []);
    const db = {
      ...prisma,
      notice: {
        ...prisma.notice,
        findFirst: jest.fn().mockResolvedValue(enrolled ? row : null),
      },
      noticeRecipient: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const audit = { stage: jest.fn() };
    const service = new NoticesService(
      db as unknown as PrismaService,
      {} as NoticeTargetService,
      {
        describe: jest.fn().mockResolvedValue(new Map()),
        pick: jest.fn().mockReturnValue([]),
      } as unknown as AttachmentsService,
      audit as unknown as AuditService,
    );
    return { service, db, audit };
  }

  it('lists the active notice of the new audience, unread', async () => {
    const { service, db } = lateSetup();
    db.notice.findMany
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([{ id: 'n1' }]);
    db.notice.count.mockResolvedValue(1);
    const page = await service.list(parent, guardianScope(), {
      page: 1,
      pageSize: 20,
    });
    expect(page.data).toHaveLength(1);
    expect(page.data[0].read).toBe(false);
    // The list reaches beyond the frozen recipient rows.
    const [args] = db.notice.findMany.mock.calls[0] as [{ where: unknown }];
    expect(JSON.stringify(args.where)).toContain('"sectionIds"');
  });

  it('opening it creates the recipient row, already read (counted in the receipts)', async () => {
    const { service, db, audit } = lateSetup();
    await expect(service.markRead(parent, 'n1')).resolves.toEqual({
      ok: true,
    });
    const [query] = db.notice.findFirst.mock.calls[0] as [
      { where: { AND: unknown[] } },
    ];
    expect(query.where.AND[0]).toEqual({ id: 'n1' });
    expect(db.noticeRecipient.createMany).toHaveBeenCalledWith({
      data: [
        {
          noticeId: 'n1',
          userId: 'parent-1',
          readAt: expect.any(Date) as Date,
        },
      ],
      skipDuplicates: true,
    });
    expect(audit.stage).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'notice.read', entityId: 'n1' }),
    );
  });

  it('cannot open a notice outside their audience', async () => {
    const { service, db } = lateSetup(false);
    // Still has a guardian record, so the filter exists but matches nothing.
    await expect(service.markRead(parent, 'n1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(db.noticeRecipient.createMany).not.toHaveBeenCalled();
  });
});
