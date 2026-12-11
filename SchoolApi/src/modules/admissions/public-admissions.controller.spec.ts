import type { PrismaService } from '../../core/prisma/prisma.service';
import type { PublicApplicationInputDto } from './dto/public-admission.dto';
import { PublicAdmissionsController } from './public-admissions.controller';

const SCHOOL = 'school-1';
const BRANCH = '0190b0b0-0000-7000-8000-000000000001';
const SESSION = '0190b0b0-0000-7000-8000-000000000002';
const CLASS = '0190b0b0-0000-7000-8000-000000000003';
const REQUEST = '0190b0b0-0000-7000-8000-0000000000aa';

const row = (applicationNo: string) => ({
  applicationNo,
  publicRef: 'REF',
  childName: 'Ali Khan',
  status: 'SUBMITTED',
  createdAt: new Date('2026-12-09T05:00:00Z'),
  schoolClass: { name: 'Class 1' },
});

function setup() {
  const findExisting = jest.fn();
  const findOpen = jest.fn().mockResolvedValue([]);
  const create = jest.fn();
  const prisma = {
    school: { findUnique: jest.fn().mockResolvedValue({ id: SCHOOL }) },
    academicSession: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: SESSION, schoolId: SCHOOL, branchId: BRANCH }),
    },
    schoolClass: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: CLASS, schoolId: SCHOOL, name: 'Class 1' }),
    },
    branch: {
      findUnique: jest.fn().mockResolvedValue({ id: BRANCH, schoolId: SCHOOL }),
    },
    admissionApplication: { findUnique: findExisting, findMany: findOpen },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) =>
      fn({ admissionApplication: { create } }),
    ),
  };
  const sequences = { next: jest.fn().mockResolvedValue(7) };
  const controller = new PublicAdmissionsController(
    prisma as unknown as PrismaService,
    sequences,
  );
  return { controller, findExisting, findOpen, create };
}

const dto = (clientRequestId?: string): PublicApplicationInputDto =>
  ({
    branchId: BRANCH,
    sessionId: SESSION,
    classId: CLASS,
    child: { firstName: 'Ali', lastName: 'Khan', dob: '2019-05-01' },
    guardians: [{ name: 'Khan', phone: '03001234567', isPrimary: true }],
    clientRequestId,
  }) as unknown as PublicApplicationInputDto;

describe('PublicAdmissionsController.apply idempotency (audit W13)', () => {
  it('returns the first application when the same form is submitted again', async () => {
    const { controller, findExisting, create } = setup();
    findExisting.mockResolvedValue(row('APP-2026-0001'));

    const result = await controller.apply('QATS', dto(REQUEST));

    expect(result.applicationNo).toBe('APP-2026-0001');
    expect(create).not.toHaveBeenCalled();
    expect(findExisting).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          schoolId_clientRequestId: {
            schoolId: SCHOOL,
            clientRequestId: REQUEST,
          },
        },
      }),
    );
  });

  it('stores the request id on a new application', async () => {
    const { controller, findExisting, create } = setup();
    findExisting.mockResolvedValue(null);
    create.mockResolvedValue(row('APP-2026-0007'));

    const result = await controller.apply('QATS', dto(REQUEST));

    expect(result.applicationNo).toBe('APP-2026-0007');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ clientRequestId: REQUEST }) as unknown,
      }),
    );
  });

  it('returns the winner when a concurrent submit hits the unique key', async () => {
    const { controller, findExisting, create } = setup();
    findExisting
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row('APP-2026-0008'));
    const clash = Object.assign(new Error('Unique constraint failed'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
    });
    create.mockRejectedValue(clash);

    const result = await controller.apply('QATS', dto(REQUEST));

    expect(result.applicationNo).toBe('APP-2026-0008');
  });

  it('without a request id always creates (older clients)', async () => {
    const { controller, findExisting, create } = setup();
    create.mockResolvedValue(row('APP-2026-0009'));

    await controller.apply('QATS', dto());

    expect(findExisting).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
  });
});

describe('PublicAdmissionsController.apply duplicates (live QA)', () => {
  it('refuses a second open application for the same child and phone', async () => {
    const { controller, findExisting, findOpen, create } = setup();
    findExisting.mockResolvedValue(null);
    findOpen.mockResolvedValue([
      {
        id: 'app-6',
        applicationNo: 'APP-2026-0006',
        child: { firstName: 'ali', lastName: 'KHAN ', dob: '2019-05-01' },
        guardians: [{ phone: '+92 300 1234567' }],
      },
    ]);

    await expect(
      controller.apply('QATS', dto('0190b0b0-0000-7000-8000-0000000000bb')),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(create).not.toHaveBeenCalled();
  });

  it('accepts a child of the same name and birthday from another family', async () => {
    const { controller, findOpen, create } = setup();
    findOpen.mockResolvedValue([
      {
        id: 'app-6',
        applicationNo: 'APP-2026-0006',
        child: { firstName: 'Ali', lastName: 'Khan', dob: '2019-05-01' },
        guardians: [{ phone: '03219999999' }],
      },
    ]);
    create.mockResolvedValue(row('APP-2026-0010'));

    const result = await controller.apply('QATS', dto());

    expect(result.applicationNo).toBe('APP-2026-0010');
  });
});
