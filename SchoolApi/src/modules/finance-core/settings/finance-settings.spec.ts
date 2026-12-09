import {
  assertAdvanceAllowed,
  assertBooksOpen,
  BOOKS_CLOSED_KEY,
  DEFAULT_MAX_ADVANCE_MINOR,
  financeRules,
  MAX_ADVANCE_KEY,
  principalOnlyChange,
} from './finance-settings';
import { FinanceSettingsService } from './finance-settings.service';
import type { AuditService } from '../../../core/audit/audit.service';
import type { AuthUser } from '../../../core/common/types/auth-user';
import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { Scope } from '../../../core/rbac/scope/scope';

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe('financeRules', () => {
  it('defaults to open books and the default advance limit', () => {
    expect(financeRules([])).toEqual({
      booksClosedUntil: null,
      maxAdvanceMinor: DEFAULT_MAX_ADVANCE_MINOR,
    });
  });

  it('reads stored values and ignores malformed ones', () => {
    expect(
      financeRules([
        { key: BOOKS_CLOSED_KEY, value: '2026-11-30' },
        { key: MAX_ADVANCE_KEY, value: 500_000 },
      ]),
    ).toEqual({ booksClosedUntil: d('2026-11-30'), maxAdvanceMinor: 500_000n });
    expect(
      financeRules([
        { key: BOOKS_CLOSED_KEY, value: { date: 'x' } },
        { key: MAX_ADVANCE_KEY, value: -1 },
      ]),
    ).toEqual({
      booksClosedUntil: null,
      maxAdvanceMinor: DEFAULT_MAX_ADVANCE_MINOR,
    });
  });
});

describe('assertBooksOpen (audit F-12)', () => {
  const rules = { booksClosedUntil: d('2026-11-30') };

  it('refuses records dated on or before the closed date', () => {
    expect(() => assertBooksOpen(rules, d('2026-11-30'), 'income')).toThrow(
      /Books are closed up to 2026-11-30/,
    );
    expect(() => assertBooksOpen(rules, d('2026-11-20'), 'income')).toThrow();
  });

  it('allows later dates and branches without a lock', () => {
    expect(() =>
      assertBooksOpen(rules, d('2026-12-01'), 'income'),
    ).not.toThrow();
    expect(() =>
      assertBooksOpen({ booksClosedUntil: null }, d('2020-01-01'), 'income'),
    ).not.toThrow();
  });
});

describe('assertAdvanceAllowed (audit F-05)', () => {
  it('allows no advance, small advances and confirmed ones', () => {
    expect(() => assertAdvanceAllowed(0n, 100n, false)).not.toThrow();
    expect(() => assertAdvanceAllowed(100n, 100n, false)).not.toThrow();
    expect(() => assertAdvanceAllowed(4_500_000n, 100n, true)).not.toThrow();
  });

  it('refuses an unconfirmed advance above the limit (typo with an extra zero)', () => {
    expect(() => assertAdvanceAllowed(4_500_000n, 2_000_000n, false)).toThrow(
      /advance credit/,
    );
  });
});

describe('principalOnlyChange (books reopen / advance limit)', () => {
  const before = {
    booksClosedUntil: d('2026-10-31'),
    maxAdvanceMinor: DEFAULT_MAX_ADVANCE_MINOR,
  };

  it('lets anyone with fees.approve close the books further', () => {
    expect(
      principalOnlyChange(before, { booksClosedUntil: '2026-11-30' }),
    ).toBe(null);
    expect(
      principalOnlyChange(before, { booksClosedUntil: '2026-10-31' }),
    ).toBe(null);
    expect(
      principalOnlyChange(
        { ...before, booksClosedUntil: null },
        { booksClosedUntil: '2026-11-30' },
      ),
    ).toBe(null);
    expect(
      principalOnlyChange(
        { ...before, booksClosedUntil: null },
        { booksClosedUntil: null },
      ),
    ).toBe(null);
  });

  it('reserves reopening (earlier date or null) for the principal', () => {
    expect(
      principalOnlyChange(before, { booksClosedUntil: '2026-09-30' }),
    ).toMatch(/reopen/);
    expect(principalOnlyChange(before, { booksClosedUntil: null })).toMatch(
      /reopen/,
    );
  });

  it('reserves changing the advance limit, but not re-sending it', () => {
    expect(principalOnlyChange(before, { maxAdvanceMinor: 1 })).toMatch(
      /advance limit/,
    );
    expect(
      principalOnlyChange(before, {
        maxAdvanceMinor: Number(DEFAULT_MAX_ADVANCE_MINOR),
      }),
    ).toBe(null);
  });
});

describe('FinanceSettingsService.update role gate', () => {
  function setup() {
    const tx = { branchSetting: { upsert: jest.fn(), deleteMany: jest.fn() } };
    const prisma = {
      branch: {
        findUnique: jest.fn().mockResolvedValue({ id: 'b1', schoolId: 's1' }),
      },
      branchSetting: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ key: BOOKS_CLOSED_KEY, value: '2026-10-31' }]),
      },
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    };
    const service = new FinanceSettingsService(
      prisma as unknown as PrismaService,
      { stage: jest.fn() } as unknown as AuditService,
    );
    return { service, tx };
  }
  const scope = { assertManageBranch: jest.fn() } as unknown as Scope;
  const as = (activeRole: string) =>
    ({ id: 'u1', activeRole }) as unknown as AuthUser;

  it('refuses an accountant reopening the books', async () => {
    const { service, tx } = setup();
    await expect(
      service.update(as('ACCOUNTANT'), scope, {
        branchId: 'b1',
        booksClosedUntil: null,
      }),
    ).rejects.toThrow('Only the principal can reopen closed books');
    await expect(
      service.update(as('ACCOUNTANT'), scope, {
        branchId: 'b1',
        maxAdvanceMinor: 1,
      }),
    ).rejects.toThrow('advance limit');
    expect(tx.branchSetting.deleteMany).not.toHaveBeenCalled();
    expect(tx.branchSetting.upsert).not.toHaveBeenCalled();
  });

  it('lets an accountant close further and a principal or super admin reopen', async () => {
    const { service, tx } = setup();
    await service.update(as('ACCOUNTANT'), scope, {
      branchId: 'b1',
      booksClosedUntil: '2026-11-30',
    });
    await service.update(as('PRINCIPAL'), scope, {
      branchId: 'b1',
      booksClosedUntil: null,
    });
    await service.update(as('SUPER_ADMIN'), scope, {
      branchId: 'b1',
      maxAdvanceMinor: 1,
    });
    expect(tx.branchSetting.upsert).toHaveBeenCalledTimes(2);
    expect(tx.branchSetting.deleteMany).toHaveBeenCalledTimes(1);
  });
});
