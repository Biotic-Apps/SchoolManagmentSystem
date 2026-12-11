import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { Scope, subjectSectionKey } from '../../core/rbac/scope/scope';
import { DiaryAccessService, ownSubjectsOnly } from './diary-access.service';

const SECTION = {
  id: 'sec-1',
  branchId: 'br-1',
  schoolId: 'sch-1',
  classId: 'cls-1',
  sessionId: 'ses-1',
};

const user = (activeRole: string, permissions: string[] = []): AuthUser =>
  ({
    id: 'u-1',
    activeRole,
    permissions: new Set(permissions),
  }) as unknown as AuthUser;

/** Class teacher of sec-1 who also teaches Maths there (not English). */
const classTeacherScope = () =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: ['sec-1'],
    memberSchoolIds: ['sch-1'],
    memberBranchIds: ['br-1'],
    classSectionIds: ['sec-1'],
    subjectSectionKeys: [subjectSectionKey('sec-1', 'maths')],
    sectionLimited: true,
  });

const principalScope = () =>
  Scope.createLimited({
    schoolIds: [],
    branchIds: ['br-1'],
    sectionIds: [],
    memberSchoolIds: ['sch-1'],
    memberBranchIds: ['br-1'],
  });

function service() {
  const prisma = {
    section: { findUnique: jest.fn().mockResolvedValue(SECTION) },
    classSubject: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { subject: { id: 'maths', name: 'Maths' } },
          { subject: { id: 'english', name: 'English' } },
        ]),
    },
    staffAssignment: { findFirst: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;
  return new DiaryAccessService(prisma);
}

describe('diary access (owner rule: a teacher sees only their own subjects)', () => {
  it('limits teachers, not helpers, principals or parents', () => {
    expect(ownSubjectsOnly(user('TEACHER'), classTeacherScope())).toBe(true);
    expect(ownSubjectsOnly(user('HELPER'), classTeacherScope())).toBe(false);
    expect(ownSubjectsOnly(user('PRINCIPAL'), principalScope())).toBe(false);
  });

  it('a class teacher cannot write another teacher’s subject', async () => {
    const access = service();
    await expect(
      access.writer(user('TEACHER'), classTeacherScope(), 'sec-1', 'maths'),
    ).resolves.toMatchObject({ onBehalfOfStaffId: null });
    await expect(
      access.writer(user('TEACHER'), classTeacherScope(), 'sec-1', 'english'),
    ).rejects.toThrow();
  });

  it('reads only own subject pairs or own entries', () => {
    const filter = service().readFilter(user('TEACHER'), classTeacherScope());
    expect(filter).toEqual({
      OR: [{ sectionId: 'sec-1', subjectId: 'maths' }, { authorId: 'u-1' }],
    });
    expect(service().readFilter(user('PRINCIPAL'), principalScope())).toEqual(
      {},
    );
  });

  it('offers a teacher only their subjects; a principal gets all', async () => {
    const access = service();
    await expect(
      access.writableSubjects(user('TEACHER'), classTeacherScope(), 'sec-1'),
    ).resolves.toEqual([{ id: 'maths', name: 'Maths' }]);
    await expect(
      access.writableSubjects(
        user('PRINCIPAL', ['teacherwork.proxy']),
        principalScope(),
        'sec-1',
      ),
    ).resolves.toHaveLength(2);
  });
});
