import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';
import { BranchAccess } from '../../expenses/branch-access';
import type { CreateItemDto } from '../dto/item.dto';
import type { StockLedger } from '../stock/stock-ledger';
import { ItemsService } from './items.service';

const dto = {
  sku: 'PEN-1',
  name: 'Pen',
  category: 'STATIONERY',
  unit: 'pcs',
  reorderLevel: 0,
  isAsset: false,
  saleable: false,
} as unknown as CreateItemDto;

function setup(managedBranches: number) {
  const prisma = {
    branch: {
      count: jest.fn().mockResolvedValue(managedBranches),
    },
    inventoryItem: {
      create: jest.fn().mockImplementation(({ data }: { data: object }) =>
        Promise.resolve({
          id: 'item-1',
          status: 'ACTIVE',
          createdAt: new Date('2026-12-01T00:00:00Z'),
          ...data,
        }),
      ),
    },
  };
  const service = new ItemsService(
    prisma as unknown as PrismaService,
    new BranchAccess(prisma as unknown as PrismaService),
    {} as StockLedger,
    { stage: jest.fn() } as unknown as AuditService,
  );
  return { service, prisma };
}

const branchScope = (branchIds: string[]) =>
  ({
    guardian: false,
    global: false,
    schoolIds: new Set<string>(),
    memberSchoolIds: new Set(['s1']),
    branchIds: new Set(branchIds),
    canManageSchool: () => false,
  }) as unknown as Scope;

describe('ItemsService.create catalogue scope (audit S17)', () => {
  it('lets a branch-scoped accountant add an item to their school', async () => {
    const { service, prisma } = setup(1);
    await expect(
      service.create(branchScope(['b1']), dto),
    ).resolves.toMatchObject({ schoolId: 's1', sku: 'PEN-1' });
    expect(prisma.branch.count).toHaveBeenCalledWith({
      where: { schoolId: 's1', id: { in: ['b1'] } },
    });
  });

  it('refuses a caller who manages no branch of the school', async () => {
    const { service, prisma } = setup(0);
    await expect(service.create(branchScope([]), dto)).rejects.toThrow(
      'Outside your scope',
    );
    expect(prisma.inventoryItem.create).not.toHaveBeenCalled();
  });
});
