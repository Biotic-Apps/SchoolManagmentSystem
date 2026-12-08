import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { ApprovalService } from '../../core/approvals/approval.service';
import type { AuditService } from '../../core/audit/audit.service';
import { parseDate } from '../../core/common/dates';
import { ErrorCode } from '../../core/common/errors/error-code.enum';
import { schoolDate } from '../../core/common/school-time';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { NotificationService } from '../../core/notifications/notification.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { SchoolPeopleService } from '../school-day/school-people.service';
import type { SchoolScheduleService } from '../school-day/school-schedule.service';
import type { StudentPlacementService } from '../school-day/student-placement.service';
import { DeparturesService } from './departures/departures.service';
import { EarlyLeaveService } from './early-leave/early-leave.service';
import { assertLeaveNotPassed } from './early-leave/early-leave-rules';
import { AddPickupPersonDto } from './dto/pickup.dto';
import type { EarlyLeaveMapper } from './early-leave/early-leave.mapper';

const USER = { id: 'u1', activeRole: 'PRINCIPAL' } as AuthUser;
const SCOPE = {} as Scope;
const DAY_MS = 86_400_000;
const today = () => schoolDate();
const dayOffset = (days: number) =>
  schoolDate(new Date(Date.now() + days * DAY_MS));

describe('EarlyLeaveService.request date', () => {
  function setup() {
    const placements = { read: jest.fn().mockRejectedValue(new Error('next')) };
    const service = new EarlyLeaveService(
      {} as PrismaService,
      placements as unknown as StudentPlacementService,
      {} as SchoolPeopleService,
      {} as ApprovalService,
      {} as NotificationService,
      {} as AuditService,
      {} as EarlyLeaveMapper,
      {} as SchoolScheduleService,
    );
    return { service, placements };
  }
  const dto = (date: string) => ({
    studentId: 's1',
    date,
    time: '11:30',
    reason: 'Dentist',
  });

  it('rejects a past date', async () => {
    const { service, placements } = setup();
    await expect(
      service.request(USER, SCOPE, dto(dayOffset(-7))),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(placements.read).not.toHaveBeenCalled();
  });

  it.each([0, 1])('accepts today + %i days', async (days) => {
    const { service, placements } = setup();
    await expect(
      service.request(USER, SCOPE, dto(days ? dayOffset(days) : today())),
    ).rejects.toThrow('next');
    expect(placements.read).toHaveBeenCalled();
  });
});

describe('DeparturesService.record early-leave day', () => {
  function setup(leaveDate: string) {
    const prisma = {
      pickupPerson: {
        findUnique: jest.fn().mockResolvedValue({
          studentId: 's1',
          status: 'VERIFIED',
          name: 'Uncle',
        }),
      },
      earlyLeave: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'l1',
          studentId: 's1',
          status: 'APPROVED',
          date: parseDate(leaveDate),
        }),
      },
      $transaction: jest.fn().mockRejectedValue(new Error('saved')),
    };
    const placements = {
      read: jest.fn().mockResolvedValue({
        studentId: 's1',
        schoolId: 'sc',
        branchId: 'b',
        name: 'Ali',
      }),
    };
    const service = new DeparturesService(
      prisma as unknown as PrismaService,
      placements as unknown as StudentPlacementService,
      {} as SchoolPeopleService,
      {} as NotificationService,
      {} as AuditService,
      {
        assertRecentPast: jest.fn().mockResolvedValue(undefined),
      } as unknown as SchoolScheduleService,
    );
    return { service, prisma };
  }
  const dto = (at?: string) => ({
    studentId: 's1',
    earlyLeaveId: 'l1',
    pickedUpBy: { pickupPersonId: 'p1' },
    at,
  });

  it('rejects an early leave for another day', async () => {
    const { service, prisma } = setup(dayOffset(1));
    await expect(service.record(USER, SCOPE, dto())).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Early leave is for a different day',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("accepts today's early leave", async () => {
    const { service } = setup(today());
    await expect(service.record(USER, SCOPE, dto())).rejects.toThrow('saved');
  });

  it('rejects a departure time in the future', async () => {
    const { service, prisma } = setup(today());
    const later = new Date(Date.now() + 3 * 60 * 60_000).toISOString();
    await expect(service.record(USER, SCOPE, dto(later))).rejects.toMatchObject(
      { code: ErrorCode.VALIDATION_FAILED },
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('assertLeaveNotPassed', () => {
  // 2026-12-08 13:30 in Karachi.
  const NOW = new Date('2026-12-08T08:30:00.000Z');

  it("refuses to approve yesterday's or an already-passed request", () => {
    expect(() =>
      assertLeaveNotPassed(
        { date: parseDate('2026-12-07'), time: '11:30' },
        NOW,
      ),
    ).toThrow('This early leave time has already passed');
    expect(() =>
      assertLeaveNotPassed(
        { date: parseDate('2026-12-08'), time: '12:00' },
        NOW,
      ),
    ).toThrow('already passed');
  });

  it('allows a request later today', () => {
    expect(() =>
      assertLeaveNotPassed(
        { date: parseDate('2026-12-08'), time: '13:45' },
        NOW,
      ),
    ).not.toThrow();
  });
});

describe('AddPickupPersonDto', () => {
  const errors = (body: object) =>
    validateSync(plainToInstance(AddPickupPersonDto, body)).map(
      (e) => e.property,
    );

  it('rejects a blank name and a non-numeric phone', () => {
    expect(errors({ name: '  ', relation: 'x', phone: 'abcde' })).toEqual([
      'name',
      'phone',
    ]);
  });

  it('accepts a real person', () => {
    expect(
      errors({
        name: ' Uncle Raza ',
        relation: 'Uncle',
        phone: '+92 300 1234567',
      }),
    ).toEqual([]);
  });
});

describe('EarlyLeaveService.get', () => {
  function getSetup(row: unknown) {
    const findFirst = jest.fn().mockResolvedValue(row);
    const mapper = { toDto: jest.fn().mockResolvedValue({ id: 'l1' }) };
    const service = new EarlyLeaveService(
      { earlyLeave: { findFirst } } as unknown as PrismaService,
      {} as StudentPlacementService,
      {} as SchoolPeopleService,
      {} as ApprovalService,
      {} as NotificationService,
      {} as AuditService,
      mapper as unknown as EarlyLeaveMapper,
      {} as SchoolScheduleService,
    );
    return { service, findFirst };
  }
  const staffScope = {
    guardian: null,
    sectionFilter: () => ({ branchId: { in: ['b1'] } }),
  } as unknown as Scope;

  it('reads the request within the caller scope', async () => {
    const { service, findFirst } = getSetup({ id: 'l1' });
    await expect(service.get(staffScope, 'l1')).resolves.toEqual({ id: 'l1' });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ id: 'l1' }, { branchId: { in: ['b1'] } }] },
      }),
    );
  });

  it('answers 404 outside the scope', async () => {
    const { service } = getSetup(null);
    await expect(service.get(staffScope, 'l2')).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });
  });
});
