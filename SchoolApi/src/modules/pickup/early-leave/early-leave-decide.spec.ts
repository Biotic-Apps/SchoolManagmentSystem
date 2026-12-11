import type { ApprovalService } from '../../../core/approvals/approval.service';
import type { AuditService } from '../../../core/audit/audit.service';
import { parseDate } from '../../../core/common/dates';
import { ErrorCode } from '../../../core/common/errors/error-code.enum';
import { schoolDate } from '../../../core/common/school-time';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { NotificationService } from '../../../core/notifications/notification.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope, type ScopeIds } from '../../../core/rbac/scope/scope';
import type { SchoolPeopleService } from '../../school-day/school-people.service';
import type { SchoolScheduleService } from '../../school-day/school-schedule.service';
import type { StudentPlacementService } from '../../school-day/student-placement.service';
import { canDecideEarlyLeave } from './early-leave-rules';
import type { EarlyLeaveMapper } from './early-leave.mapper';
import { EarlyLeaveService } from './early-leave.service';

const SCHOOL = 'school-1';
const BRANCH = 'branch-1';
const SECTION = 'section-1';
const OTHER_SECTION = 'section-2';
const USER = { id: 'decider', activeRole: 'TEACHER' } as AuthUser;
const tomorrow = () => parseDate(schoolDate(new Date(Date.now() + 86_400_000)));

const LEAVE = {
  sectionId: SECTION,
  branchId: BRANCH,
  schoolId: SCHOOL,
};

function limited(ids: Partial<ScopeIds>): Scope {
  return Scope.createLimited({
    schoolIds: [],
    branchIds: [],
    sectionIds: [],
    memberSchoolIds: [SCHOOL],
    memberBranchIds: [BRANCH],
    ...ids,
  });
}

// Teachers are section-limited: branch membership never manages the branch.
const classTeacher = (sectionId = SECTION) =>
  limited({
    sectionIds: [sectionId],
    classSectionIds: [sectionId],
    sectionLimited: true,
  });
const subjectTeacher = () =>
  limited({
    sectionIds: [SECTION],
    subjectSectionKeys: [`${SECTION}:maths`],
    sectionLimited: true,
  });
const principal = () => limited({ branchIds: [BRANCH] });

function setup() {
  const leave = {
    id: 'leave-1',
    ...LEAVE,
    studentId: 'student-1',
    date: tomorrow(),
    time: '11:30',
    status: 'REQUESTED',
    approvalId: 'approval-1',
  };
  const prisma = {
    earlyLeave: {
      findUnique: jest.fn().mockResolvedValue(leave),
      findUniqueOrThrow: jest.fn().mockResolvedValue(leave),
    },
  };
  const approvals = {
    decideAuthorized: jest.fn().mockResolvedValue(undefined),
  };
  const mapper = { toDto: jest.fn().mockResolvedValue({ id: leave.id }) };
  const service = new EarlyLeaveService(
    prisma as unknown as PrismaService,
    {} as StudentPlacementService,
    {} as SchoolPeopleService,
    approvals as unknown as ApprovalService,
    {} as NotificationService,
    {} as AuditService,
    mapper as unknown as EarlyLeaveMapper,
    {} as SchoolScheduleService,
  );
  return { service, approvals };
}

describe('EarlyLeaveService.decide (owner decision 2026-12-11)', () => {
  it.each(['APPROVED', 'REJECTED'] as const)(
    'class teacher of the section: %s',
    async (decision) => {
      const { service, approvals } = setup();
      await service.decide(USER, classTeacher(), 'leave-1', decision, 'ok');
      expect(approvals.decideAuthorized).toHaveBeenCalledWith(
        USER.id,
        'approval-1',
        { decision, comment: 'ok' },
      );
    },
  );

  it('refuses a subject teacher of the section', async () => {
    const { service, approvals } = setup();
    await expect(
      service.decide(USER, subjectTeacher(), 'leave-1', 'APPROVED'),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN_SCOPE });
    expect(approvals.decideAuthorized).not.toHaveBeenCalled();
  });

  it('refuses the class teacher of another section', async () => {
    const { service, approvals } = setup();
    await expect(
      service.decide(USER, classTeacher(OTHER_SECTION), 'leave-1', 'REJECTED'),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN_SCOPE });
    expect(approvals.decideAuthorized).not.toHaveBeenCalled();
  });

  it('lets the principal of the branch decide', async () => {
    const { service, approvals } = setup();
    await service.decide(USER, principal(), 'leave-1', 'APPROVED');
    expect(approvals.decideAuthorized).toHaveBeenCalledWith(
      USER.id,
      'approval-1',
      { decision: 'APPROVED', comment: undefined },
    );
  });
});

describe('canDecideEarlyLeave', () => {
  it('class teacher of the section, branch and school managers', () => {
    expect(canDecideEarlyLeave(classTeacher(), LEAVE)).toBe(true);
    expect(canDecideEarlyLeave(principal(), LEAVE)).toBe(true);
    expect(canDecideEarlyLeave(limited({ schoolIds: [SCHOOL] }), LEAVE)).toBe(
      true,
    );
    expect(canDecideEarlyLeave(Scope.createGlobal(), LEAVE)).toBe(true);
  });

  it('not a subject teacher, another class teacher or a branch member', () => {
    expect(canDecideEarlyLeave(subjectTeacher(), LEAVE)).toBe(false);
    expect(canDecideEarlyLeave(classTeacher(OTHER_SECTION), LEAVE)).toBe(false);
    expect(canDecideEarlyLeave(limited({}), LEAVE)).toBe(false);
  });
});
