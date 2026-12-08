import type { AuthUser } from '../../core/common/types/auth-user';
import type { FileRefService } from '../../core/files/file-ref.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { HomeworkMapper } from './homework.mapper';
import { HomeworkService } from './homework.service';

const section = { id: 'sec', branchId: 'b', schoolId: 's', classId: 'c' };

function setup(opts: { teaches: boolean; proxy?: boolean; manages?: boolean }) {
  const prisma = {
    section: { findUnique: jest.fn().mockResolvedValue(section) },
    homework: {
      create: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue({
        id: 'hw',
        schoolId: 's',
        sectionId: 'sec',
        subjectId: 'eng',
        status: 'ACTIVE',
        assignedById: 'other',
        dueDate: new Date('2099-01-01T00:00:00Z'),
        section,
      }),
      update: jest.fn().mockResolvedValue({}),
    },
    enrollment: { findFirst: jest.fn().mockResolvedValue({ id: 'e' }) },
    homeworkSubmission: {
      findUnique: jest.fn().mockResolvedValue({ status: 'GRADED' }),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  const scope = {
    assertReadSection: jest.fn(),
    assertGuardianStudent: jest.fn(),
    canTeach: jest.fn().mockReturnValue(opts.teaches),
    canManageBranch: jest.fn().mockReturnValue(opts.manages ?? false),
  } as unknown as Scope;
  const user = {
    id: 'teacher2',
    permissions: new Set(opts.proxy ? ['teacherwork.proxy'] : []),
  } as unknown as AuthUser;
  const service = new HomeworkService(
    prisma as unknown as PrismaService,
    {
      toHomeworkDto: jest.fn(),
      toSubmissionDto: jest.fn(),
    } as unknown as HomeworkMapper,
    { assertUsable: jest.fn() } as unknown as FileRefService,
  );
  return { service, prisma, scope, user };
}

const dto = {
  sectionId: 'sec',
  subjectId: 'eng',
  title: 'Essay',
  description: 'Write',
  dueDate: '2099-01-01',
};

describe('HomeworkService subject access (mirrors the diary)', () => {
  it('refuses a teacher who does not teach the subject in the section', async () => {
    const { service, scope, user, prisma } = setup({ teaches: false });
    await expect(service.create(user, scope, dto)).rejects.toThrow(
      'You do not teach this subject in this section',
    );
    expect(prisma.homework.create).not.toHaveBeenCalled();
  });

  it('lets branch management with teacherwork.proxy set it', async () => {
    const { service, scope, user, prisma } = setup({
      teaches: false,
      proxy: true,
      manages: true,
    });
    await service.create(user, scope, dto);
    expect(prisma.homework.create).toHaveBeenCalled();
  });

  it('refuses a past due date', async () => {
    const { service, scope, user } = setup({ teaches: true });
    await expect(
      service.create(user, scope, { ...dto, dueDate: '2020-01-01' }),
    ).rejects.toThrow('dueDate cannot be in the past');
  });

  it('teacher without homework.delete cannot remove homework set by someone else', async () => {
    const { service, scope, user } = setup({ teaches: true });
    await expect(service.archive(user, scope, 'hw')).rejects.toThrow(
      'You can only remove homework you set',
    );
  });
});

describe('HomeworkService re-submission', () => {
  it('refuses to re-submit a graded submission', async () => {
    const { service, scope, user, prisma } = setup({ teaches: true });
    await expect(
      service.submit(user, scope, 'hw', 'st', { text: 'again' }),
    ).rejects.toThrow('graded');
    expect(prisma.homeworkSubmission.upsert).not.toHaveBeenCalled();
  });

  it('allows re-submission after the teacher returned it', async () => {
    const { service, scope, user, prisma } = setup({ teaches: true });
    prisma.homeworkSubmission.findUnique.mockResolvedValueOnce({
      status: 'RETURNED',
    });
    await service.submit(user, scope, 'hw', 'st', { text: 'again' });
    expect(prisma.homeworkSubmission.upsert).toHaveBeenCalled();
  });
});
