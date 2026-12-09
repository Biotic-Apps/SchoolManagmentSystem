import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { FileRefService } from '../../core/files/file-ref.service';
import type { UrlSigner } from '../../core/files/url-signer';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { BranchAccess } from '../expenses/branch-access';
import type { FinanceSettingsService } from '../finance-core/settings/finance-settings.service';
import { IncomeService } from './income.service';

const user = { id: 'acc' } as AuthUser;
const scope = { assertManageBranch: jest.fn() } as unknown as Scope;
const row = {
  id: 'inc-1',
  schoolId: 's1',
  branchId: 'b1',
  categoryId: 'cat',
  receivedOn: new Date('2026-11-20T00:00:00.000Z'),
  receiptFileId: null,
};

function setup(closed = false) {
  const income = {
    create: jest.fn().mockRejectedValue(new Error('stop after checks')),
    findUnique: jest.fn().mockResolvedValue(row),
    delete: jest.fn(),
    update: jest.fn(),
  };
  const prisma = {
    incomeCategory: { findFirst: jest.fn().mockResolvedValue({ id: 'cat' }) },
    income,
  } as unknown as PrismaService;
  const access = {
    manage: jest.fn().mockResolvedValue({ id: 'b1', schoolId: 's1' }),
  } as unknown as BranchAccess;
  const files = {
    assertUsable: jest.fn().mockRejectedValue(new Error('not accessible')),
  };
  const finance = {
    assertOpen: jest.fn(() =>
      closed
        ? Promise.reject(new Error('Books are closed'))
        : Promise.resolve(),
    ),
  };
  const service = new IncomeService(
    prisma,
    access,
    {} as UrlSigner,
    { stage: jest.fn() } as unknown as AuditService,
    files as unknown as FileRefService,
    finance as unknown as FinanceSettingsService,
  );
  return { service, income, files, finance };
}

const dto = {
  branchId: 'b1',
  categoryId: 'cat',
  title: 'Hall rent',
  amountMinor: 1_500_000,
  receivedOn: '2026-11-20',
};

describe('IncomeService', () => {
  it('checks the receipt file like expenses do (audit S6)', async () => {
    const { service, files } = setup();
    await expect(
      service.create(user, scope, { ...dto, receiptFileId: 'any-file' }),
    ).rejects.toThrow('not accessible');
    expect(files.assertUsable).toHaveBeenCalledWith('any-file', {
      schoolId: 's1',
      userId: 'acc',
      purposes: ['DOCUMENT', 'ATTACHMENT'],
    });
  });

  it('refuses create, edit and delete inside closed books (audit F-12)', async () => {
    const { service, income } = setup(true);
    await expect(service.create(user, scope, dto)).rejects.toThrow(
      'Books are closed',
    );
    await expect(
      service.update(user, scope, 'inc-1', { amountMinor: 1, reason: 'fix' }),
    ).rejects.toThrow('Books are closed');
    await expect(service.remove(user, scope, 'inc-1', 'dup')).rejects.toThrow(
      'Books are closed',
    );
    expect(income.update).not.toHaveBeenCalled();
    expect(income.delete).not.toHaveBeenCalled();
  });
});
