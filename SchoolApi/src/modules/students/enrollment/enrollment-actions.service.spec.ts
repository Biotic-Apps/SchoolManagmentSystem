import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import type { LeaverInvoicesService } from '../../finance-core/leaver-invoices.service';
import type { IdCardService } from '../id-card/id-card.service';
import type { StudentAccessService } from '../student-access.service';
import { EnrollmentActionsService } from './enrollment-actions.service';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const current = {
  id: 'enr-b',
  status: 'ACTIVE',
  schoolId: 'school',
  branchId: 'br',
  sessionId: 'ses',
  sectionId: 'sec-b',
  rollNo: 3,
  startDate: day('2020-09-01'),
};
const row = (overrides: Record<string, unknown>) => ({
  ...current,
  endDate: null,
  reason: 'Parent request',
  branch: { name: 'Main' },
  session: { name: '2020-21' },
  section: { name: 'A', schoolClass: { name: 'Grade 1' } },
  ...overrides,
});

function setup() {
  const tx = {
    enrollment: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest
        .fn()
        .mockResolvedValue(row({ sectionId: 'sec-b', rollNo: 9 })),
      findUniqueOrThrow: jest.fn().mockResolvedValue(
        row({
          id: 'enr-a',
          sectionId: 'sec-a',
          rollNo: 4,
          startDate: day('2021-01-10'),
        }),
      ),
    },
  };
  const prisma = {
    section: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) => ({
        id: where.id,
        sessionId: 'ses',
        branchId: 'br',
      })),
    },
    $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const access = {
    manage: jest
      .fn()
      .mockResolvedValue({ schoolId: 'school', enrollments: [current] }),
  };
  const writer = {
    enroll: jest.fn().mockResolvedValue({ id: 'enr-a' }),
    reserveSeat: jest.fn().mockResolvedValue({ rollNo: 9 }),
  };
  const idCards = { refresh: jest.fn() };
  const service = new EnrollmentActionsService(
    prisma as unknown as PrismaService,
    access as unknown as StudentAccessService,
    writer,
    { stage: jest.fn() } as unknown as AuditService,
    {} as LeaverInvoicesService,
    idCards as unknown as IdCardService,
  );
  return { service, tx, writer, idCards };
}

const user = { id: 'principal' } as AuthUser;
const scope = {} as Scope;

describe('EnrollmentActionsService.changeSection', () => {
  it('ends the old section on the effective date and opens the new one (history kept)', async () => {
    const { service, tx, writer, idCards } = setup();
    const dto = await service.changeSection(user, scope, 'student', {
      sectionId: 'sec-a',
      effectiveDate: '2021-01-10',
      reason: 'Parent request',
    });

    expect(tx.enrollment.updateMany).toHaveBeenCalledWith({
      where: { id: 'enr-b', status: 'ACTIVE' },
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      data: expect.objectContaining({
        status: 'SECTION_CHANGED',
        endDate: day('2021-01-10'),
      }),
    });
    expect(writer.enroll).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        studentId: 'student',
        sectionId: 'sec-a',
        startDate: day('2021-01-10'),
      }),
    );
    expect(tx.enrollment.update).not.toHaveBeenCalled();
    expect(dto).toMatchObject({ id: 'enr-a', sectionId: 'sec-a' });
    expect(idCards.refresh).toHaveBeenCalledWith(
      'school',
      'student',
      'principal',
    );
  });

  it('changes only the roll number in place', async () => {
    const { service, tx, writer, idCards } = setup();
    await service.changeSection(user, scope, 'student', {
      sectionId: 'sec-b',
      effectiveDate: '2021-01-10',
      reason: 'Roll fix',
      rollNo: 9,
    });

    expect(writer.reserveSeat).toHaveBeenCalledWith(tx, 'sec-b', {
      rollNo: 9,
      excludeEnrollmentId: 'enr-b',
    });
    expect(tx.enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'enr-b' },
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        data: expect.objectContaining({ sectionId: 'sec-b', rollNo: 9 }),
      }),
    );
    expect(tx.enrollment.updateMany).not.toHaveBeenCalled();
    expect(idCards.refresh).not.toHaveBeenCalled();
  });
});
