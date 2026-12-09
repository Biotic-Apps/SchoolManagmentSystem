import { AppError } from '../../../core/common/errors/app-error';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { AuditService } from '../../../core/audit/audit.service';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import { Scope } from '../../../core/rbac/scope/scope';
import { BranchAccess } from '../../expenses/branch-access';
import type { SchoolPeopleService } from '../../school-day/school-people.service';
import type { CreateItemDto } from '../dto/item.dto';
import { ItemsService } from '../items/items.service';
import { MovementsService } from './movements.service';
import type { StockLedger } from './stock-ledger';

const branches: Record<string, { id: string; schoolId: string }> = {
  a: { id: 'a', schoolId: 'school' },
  b: { id: 'b', schoolId: 'school' },
};

/** Branch-A staff: manages A, only a member of the school. */
const branchStaff = Scope.createLimited({
  schoolIds: [],
  branchIds: ['a'],
  sectionIds: [],
  memberSchoolIds: ['school'],
  memberBranchIds: ['a'],
});

/** School member who manages no branch (read scope only). */
const memberOnly = Scope.createLimited({
  schoolIds: [],
  branchIds: [],
  sectionIds: [],
  memberSchoolIds: ['school'],
  memberBranchIds: ['a'],
});

function prisma() {
  const transaction = jest.fn();
  const createItem = jest.fn();
  const db = {
    branch: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({ ...branches[where.id], code: 'X', name: 'X' }),
      ),
      count: jest.fn().mockResolvedValue(0),
    },
    inventoryItem: {
      findFirst: jest.fn().mockResolvedValue({ id: 'item' }),
      create: createItem,
    },
    $transaction: transaction,
  } as unknown as PrismaService;
  return { db, transaction, createItem };
}

describe('inventory scope (audit S17)', () => {
  it('refuses a transfer into a branch the caller does not manage', async () => {
    const { db, transaction } = prisma();
    const service = new MovementsService(
      db,
      new BranchAccess(db),
      {} as StockLedger,
      {} as SchoolPeopleService,
      {} as AuditService,
    );
    await expect(
      service.create({ id: 'u' } as AuthUser, branchStaff, {
        branchId: 'a',
        itemId: 'item',
        type: 'TRANSFER_OUT',
        quantity: 1,
        toBranchId: 'b',
      }),
    ).rejects.toBeInstanceOf(AppError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses adding a catalogue item without manage scope in the school', async () => {
    const { db, createItem } = prisma();
    const service = new ItemsService(
      db,
      new BranchAccess(db),
      {} as StockLedger,
      {} as AuditService,
    );
    await expect(
      service.create(memberOnly, {
        branchId: 'a',
        sku: 'SH-1',
        name: 'Shirt',
        unit: 'pc',
      } as unknown as CreateItemDto),
    ).rejects.toBeInstanceOf(AppError);
    expect(createItem).not.toHaveBeenCalled();
  });
});
