import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope, subjectSectionKey } from '../../../core/rbac/scope/scope';
import { MarkSheetAccessService } from './mark-sheet-access.service';

const sheetOf = (subjectId: string) => ({
  id: `sheet-${subjectId}`,
  branchId: 'br-1',
  schoolId: 'sch-1',
  sectionId: 'sec-1',
  subjectId,
  teacherStaffId: `staff-${subjectId}`,
  paper: {},
  marks: [],
});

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

/** `taught`: subjects of sec-1 with an active subject teacher. */
function service(taught: string[]) {
  const prisma = {
    markSheet: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          ...sheetOf(where.id.replace('sheet-', '')),
          exam: { status: 'MARKS_OPEN' },
        }),
      ),
    },
    staffAssignment: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          taught.map((subjectId) => ({ sectionId: 'sec-1', subjectId })),
        ),
    },
  } as unknown as PrismaService;
  return new MarkSheetAccessService(prisma);
}

describe('mark sheet access (owner rule: marks belong to the subject teacher)', () => {
  it('a teacher enters marks for their own subject', async () => {
    const access = service(['maths', 'english']);
    await expect(
      access.write(user('TEACHER'), classTeacherScope(), 'sheet-maths'),
    ).resolves.toMatchObject({ onBehalfOfStaffId: null });
  });

  it('a class teacher cannot enter another teacher’s subject', async () => {
    const access = service(['maths', 'english']);
    await expect(
      access.write(user('TEACHER'), classTeacherScope(), 'sheet-english'),
    ).rejects.toThrow('You do not teach this subject in this section');
  });

  it('a class teacher enters a subject that has no subject teacher', async () => {
    const access = service(['maths']);
    await expect(
      access.write(user('TEACHER'), classTeacherScope(), 'sheet-english'),
    ).resolves.toMatchObject({ onBehalfOfStaffId: null });
  });

  it('a principal enters any sheet of the branch by proxy', async () => {
    const access = service(['maths', 'english']);
    await expect(
      access.write(
        user('PRINCIPAL', ['teacherwork.proxy']),
        principalScope(),
        'sheet-english',
      ),
    ).resolves.toMatchObject({ onBehalfOfStaffId: 'staff-english' });
  });

  it('helpers keep section-wide entry', async () => {
    const access = service(['maths', 'english']);
    await expect(
      access.write(user('HELPER'), classTeacherScope(), 'sheet-english'),
    ).resolves.toMatchObject({ onBehalfOfStaffId: null });
  });

  it('the class teacher still reads every sheet of the section', () => {
    const access = service(['maths', 'english']);
    expect(access.canRead(classTeacherScope(), sheetOf('english'))).toBe(true);
  });

  it('flags only the writable sheets in a list', async () => {
    const sheets = [sheetOf('maths'), sheetOf('english'), sheetOf('urdu')];
    const access = service(['maths', 'english']);
    await expect(
      access.writableIds(user('TEACHER'), classTeacherScope(), sheets),
    ).resolves.toEqual(new Set(['sheet-maths', 'sheet-urdu']));
    await expect(
      access.writableIds(
        user('PRINCIPAL', ['teacherwork.proxy']),
        principalScope(),
        sheets,
      ),
    ).resolves.toEqual(new Set(sheets.map((s) => s.id)));
  });
});
