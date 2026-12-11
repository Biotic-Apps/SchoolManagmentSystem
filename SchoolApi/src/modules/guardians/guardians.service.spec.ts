import type { AccountProvisioner } from '../../core/accounts/account-provisioner';
import type { AuditService } from '../../core/audit/audit.service';
import { AppError } from '../../core/common/errors/app-error';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { ParentLoginWriter } from '../students/registration/parent-login.writer';
import type { GuardianAccessService } from './guardian-access.service';
import { GuardiansService } from './guardians.service';

const row = {
  id: 'g-1',
  schoolId: 'school-1',
  userId: null,
  name: 'Raza Ahmed',
  relation: 'FATHER',
  cnic: null,
  phone: '+923001234567',
  email: null,
  occupation: null,
  address: null,
  user: null,
  studentLinks: [],
};

function setup(other: { name: string } | null) {
  const prisma = {
    guardian: {
      findFirst: jest.fn().mockResolvedValue(other),
      update: jest.fn().mockResolvedValue(row),
    },
  };
  const access = {
    manage: jest.fn().mockResolvedValue(row),
    read: jest.fn().mockResolvedValue(row),
  };
  const service = new GuardiansService(
    prisma as unknown as PrismaService,
    access as unknown as GuardianAccessService,
    {} as AccountProvisioner,
    {} as ParentLoginWriter,
    { stage: jest.fn() } as unknown as AuditService,
  );
  const user = {
    id: 'actor',
    permissions: new Set(['people.sensitive.view']),
  } as unknown as AuthUser;
  return { service, prisma, user, scope: { global: true } as Scope };
}

const savedCnic = ({ guardian }: ReturnType<typeof setup>['prisma']) =>
  (guardian.update.mock.calls[0] as [{ data: { cnic?: string } }])[0].data.cnic;

describe('GuardiansService.update (CNIC)', () => {
  it('refuses a CNIC that another guardian of the school holds', async () => {
    const { service, prisma, user, scope } = setup({ name: 'Bilal Khan' });
    const result = service.update(user, scope, 'g-1', {
      cnic: '3520212345671',
    });
    await expect(result).rejects.toBeInstanceOf(AppError);
    await expect(result).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'This CNIC already belongs to Bilal Khan',
      details: { field: 'cnic' },
    });
    const [query] = prisma.guardian.findFirst.mock.calls[0] as [
      { where: { cnic: { in: string[] } } },
    ];
    expect(query.where).toMatchObject({
      schoolId: 'school-1',
      id: { not: 'g-1' },
      status: 'ACTIVE',
    });
    expect(query.where.cnic.in).toContain('35202-1234567-1');
    expect(prisma.guardian.update).not.toHaveBeenCalled();
  });

  it('stores a free CNIC as digits only', async () => {
    const { service, prisma, user, scope } = setup(null);
    await service.update(user, scope, 'g-1', { cnic: '35202-1234567-1' });
    expect(savedCnic(prisma)).toBe('3520212345671');
  });

  it('leaves the CNIC alone when it is not sent', async () => {
    const { service, prisma, user, scope } = setup(null);
    await service.update(user, scope, 'g-1', { name: 'Raza Ahmed Khan' });
    expect(prisma.guardian.findFirst).not.toHaveBeenCalled();
    expect(prisma.guardian.update).toHaveBeenCalledTimes(1);
    expect(savedCnic(prisma)).toBeUndefined();
  });
});
