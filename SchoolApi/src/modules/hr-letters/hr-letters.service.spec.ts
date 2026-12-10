import type { AuditService } from '../../core/audit/audit.service';
import { ErrorCode } from '../../core/common/errors/error-code.enum';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { StorageDriver } from '../../core/files/storage/storage-driver';
import type { UrlSigner } from '../../core/files/url-signer';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { StaffAccessService } from '../staff/staff-access.service';
import {
  fillPlaceholders,
  letterDate,
  salaryText,
  unknownPlaceholders,
  type HrLetterValues,
} from './hr-letter-text';
import { HrLettersService } from './hr-letters.service';

const USER = { id: 'user-1' } as AuthUser;

const VALUES: HrLetterValues = {
  staffName: 'Naveed Akhtar',
  designation: 'Teacher',
  employeeNo: 'EMP-1',
  joiningDate: '01-Apr-2026',
  salary: 'Rs 50,000.00',
  schoolName: 'Future School',
  branchName: 'Main',
  today: '10-Dec-2026',
  effectiveDate: '10-Dec-2026',
};

describe('hr-letter-text', () => {
  it('fills known placeholders and blanks unknown ones', () => {
    expect(
      fillPlaceholders(
        '{{ staffName }} ({{designation}}) joined {{joiningDate}}{{foo}}.',
        VALUES,
      ),
    ).toBe('Naveed Akhtar (Teacher) joined 01-Apr-2026.');
  });

  it('lists distinct unknown placeholders', () => {
    expect(unknownPlaceholders('{{foo}} {{salary}} {{foo}} {{bar}}')).toEqual([
      'foo',
      'bar',
    ]);
    expect(unknownPlaceholders('{{staffName}} {{today}}')).toEqual([]);
  });

  it('formats dates as dd-MMM-yyyy', () => {
    expect(letterDate('2026-04-01')).toBe('01-Apr-2026');
    expect(letterDate(new Date('2026-12-10T00:00:00Z'))).toBe('10-Dec-2026');
    expect(letterDate(null)).toBe('');
  });

  it('uses the structure in force for the month (basic + allowances)', () => {
    const rows = [
      {
        effectiveFrom: '2026-01',
        createdAt: new Date('2026-01-01'),
        basicMinor: 4_500_000n,
        allowances: [{ name: 'House', amountMinor: 400_000 }],
      },
      {
        effectiveFrom: '2027-01',
        createdAt: new Date('2026-12-01'),
        basicMinor: 5_000_000n,
        allowances: [],
      },
    ];
    expect(salaryText(rows, '2026-12')).toBe('Rs 49,000.00');
    expect(salaryText(rows, '2027-02')).toBe('Rs 50,000.00');
    expect(salaryText([], '2026-12')).toBe('');
  });
});

function setup() {
  const template = {
    id: 'tpl-1',
    schoolId: 'school-1',
    type: 'EXPERIENCE',
    title: 'Experience letter',
    bodyTemplate:
      'This is to certify that {{staffName}} works as {{designation}} since {{joiningDate}} at {{salary}}.{{unknown}}',
    status: 'ACTIVE',
  };
  const tx = {
    file: { create: jest.fn().mockResolvedValue({ id: 'file-1' }) },
    hrLetter: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          ...data,
          issuedAt: new Date('2026-12-10T05:00:00Z'),
          createdAt: new Date('2026-12-10T05:00:00Z'),
          staff: {
            id: 'staff-1',
            name: 'Naveed Akhtar',
            designation: 'TEACHER',
          },
        }),
      ),
    },
  };
  const prisma = {
    hrLetterTemplate: {
      findUnique: jest.fn().mockResolvedValue(template),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 'tpl-2',
          status: 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        }),
      ),
    },
    school: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Future School' }),
    },
    branch: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ name: 'Main', address: null, phone: null }),
      count: jest.fn().mockResolvedValue(1),
    },
    salaryStructure: {
      findMany: jest.fn().mockResolvedValue([
        {
          effectiveFrom: '2026-01',
          createdAt: new Date('2026-01-01'),
          basicMinor: 4_500_000n,
          allowances: [{ name: 'House', amountMinor: 500_000 }],
        },
      ]),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const access = {
    manage: jest.fn().mockResolvedValue({
      id: 'staff-1',
      schoolId: 'school-1',
      branchId: 'branch-1',
      name: 'Naveed Akhtar',
      designation: 'TEACHER',
      employeeNo: 'QA-01',
      joinDate: new Date('2026-04-01T00:00:00Z'),
    }),
  };
  const signer = { sign: jest.fn((id: string) => ({ url: `/files/${id}` })) };
  const audit = { stage: jest.fn() };
  const storage = { put: jest.fn().mockResolvedValue(undefined) };
  const service = new HrLettersService(
    prisma as unknown as PrismaService,
    access as unknown as StaffAccessService,
    signer as unknown as UrlSigner,
    audit as unknown as AuditService,
    storage as unknown as StorageDriver,
  );
  return { service, prisma, tx, storage };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: { code?: string }) => e.code,
  );

describe('HrLettersService.generateLetter', () => {
  it('fills the body with readable values and attaches a stored PDF', async () => {
    const { service, storage, tx } = setup();
    const letter = await service.generateLetter(USER, {} as Scope, 'staff-1', {
      templateId: 'tpl-1',
      effectiveDate: '2026-12-10',
    });

    expect(letter.body).toBe(
      'This is to certify that Naveed Akhtar works as Teacher since 01-Apr-2026 at Rs 50,000.00.',
    );
    expect(storage.put).toHaveBeenCalledTimes(1);
    const [key, buffer, mime] = storage.put.mock.calls[0] as [
      string,
      Buffer,
      string,
    ];
    expect(key).toMatch(/^hr-letters\/\d{4}\/.+\.pdf$/);
    expect(mime).toBe('application/pdf');
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(tx.file.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          storageKey: key,
          purpose: 'DOCUMENT',
          mime: 'application/pdf',
        }) as unknown,
      }),
    );
    expect(tx.hrLetter.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ fileId: 'file-1' }) as unknown,
      }),
    );
    expect(letter.fileUrl).toBe('/files/file-1');
  });
});

describe('HrLettersService templates', () => {
  const scope = {
    canManageSchool: () => false,
    branchIds: new Set(['branch-1']),
  } as unknown as Scope;

  it('lets a branch principal of the school save a template', async () => {
    const { service, prisma } = setup();
    await service.createTemplate(USER, scope, {
      schoolId: 'school-1',
      type: 'EXPERIENCE',
      title: 'Experience letter',
      bodyTemplate: 'Dear {{staffName}}, thank you.',
    });
    expect(prisma.hrLetterTemplate.create).toHaveBeenCalled();
  });

  it('refuses users who manage no branch of the school', async () => {
    const { service, prisma } = setup();
    prisma.branch.count.mockResolvedValue(0);
    const code = await codeOf(
      service.createTemplate(USER, scope, {
        schoolId: 'school-1',
        type: 'EXPERIENCE',
        title: 'Experience letter',
        bodyTemplate: 'Dear {{staffName}}, thank you.',
      }),
    );
    expect(code).toBe(ErrorCode.FORBIDDEN_SCOPE);
  });

  it('rejects unknown placeholders with a 400 listing them', async () => {
    const { service, prisma } = setup();
    const error = await service
      .createTemplate(USER, scope, {
        schoolId: 'school-1',
        type: 'EXPERIENCE',
        title: 'Experience letter',
        bodyTemplate: 'Dear {{staffName}}, {{foo}} and {{bar}}.',
      })
      .catch((e: { code?: string; message?: string }) => e);
    expect(error).toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect((error as { message: string }).message).toContain(
      '{{foo}}, {{bar}}',
    );
    expect(prisma.hrLetterTemplate.create).not.toHaveBeenCalled();
  });
});
