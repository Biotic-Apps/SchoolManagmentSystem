import type { AppConfigService } from '../../../config/app-config.service';
import { AppError } from '../../../core/common/errors/app-error';
import type { Guardian, Prisma } from '../../../generated/prisma/client';
import type { GuardianInputDto } from '../dto/guardian-input.dto';
import type { ParentLoginWriter } from './parent-login.writer';
import { assertOnePrimary, GuardianWriter } from './guardian-writer';

const guardian = (over: Partial<Guardian> = {}): Guardian =>
  ({
    id: 'g-1',
    schoolId: 'school-1',
    userId: null,
    name: 'Raza Ahmed',
    phone: '+923001234567',
    cnic: null,
    status: 'ACTIVE',
    ...over,
  }) as Guardian;

const input = (over: Partial<GuardianInputDto> = {}): GuardianInputDto => ({
  name: ' Raza Ahmed ',
  relation: 'FATHER',
  phone: '0300-1234567',
  ...over,
});

interface Found {
  phone?: Guardian | null;
  cnic?: Guardian | null;
}

function setup(found: Found = {}) {
  const tx = {
    guardian: {
      // Lookups are told apart by the field they filter on.
      findFirst: jest.fn(({ where }: { where: Prisma.GuardianWhereInput }) =>
        Promise.resolve(
          where.cnic ? (found.cnic ?? null) : (found.phone ?? null),
        ),
      ),
      create: jest.fn(({ data }: { data: Partial<Guardian> }) =>
        Promise.resolve(guardian({ id: 'g-new', ...data })),
      ),
      update: jest.fn(
        ({ where, data }: { where: { id: string }; data: Partial<Guardian> }) =>
          Promise.resolve(guardian({ id: where.id, ...data })),
      ),
    },
  };
  const writer = new GuardianWriter(
    {} as ParentLoginWriter,
    { get: () => '+92' } as unknown as AppConfigService,
  );
  const db = tx as unknown as Prisma.TransactionClient;
  return { writer, tx, db };
}

async function caught(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    return error as AppError;
  }
  throw new Error('expected a rejection');
}

describe('GuardianWriter.resolve', () => {
  it('creates a guardian with the CNIC stored as digits only', async () => {
    const { writer, db, tx } = setup();
    const result = await writer.resolve(
      db,
      'school-1',
      input({ cnic: '35202-1234567-1' }),
      'actor',
    );
    expect(result.created).toBe(true);
    const [created] = tx.guardian.create.mock.calls[0];
    expect(created.data).toMatchObject({
      name: 'Raza Ahmed',
      cnic: '3520212345671',
      phone: '03001234567',
    });
  });

  it('matches the CNIC in any stored form', async () => {
    const { writer, db, tx } = setup();
    await writer.resolve(
      db,
      'school-1',
      input({ cnic: '3520212345671' }),
      'actor',
    );
    const where = tx.guardian.findFirst.mock.calls
      .map(([query]) => query.where)
      .find((w) => w.cnic);
    expect(where).toMatchObject({ schoolId: 'school-1', status: 'ACTIVE' });
    expect((where?.cnic as { in: string[] }).in).toContain('35202-1234567-1');
  });

  it('links the existing guardian with the same CNIC under another phone', async () => {
    const existing = guardian({ id: 'g-cnic', cnic: '35202-1234567-1' });
    const { writer, db, tx } = setup({ cnic: existing });
    const result = await writer.resolve(
      db,
      'school-1',
      input({ phone: '03111111111', cnic: '3520212345671' }),
      'actor',
    );
    expect(result).toEqual({ guardian: existing, created: false });
    expect(tx.guardian.create).not.toHaveBeenCalled();
  });

  it('still links by phone when no CNIC is given', async () => {
    const existing = guardian({ cnic: '3520212345671' });
    const { writer, db, tx } = setup({ phone: existing });
    const result = await writer.resolve(db, 'school-1', input(), 'actor');
    expect(result.guardian).toBe(existing);
    expect(tx.guardian.findFirst).toHaveBeenCalledTimes(1);
    expect(tx.guardian.update).not.toHaveBeenCalled();
  });

  it('fills in the CNIC of a phone match that had none', async () => {
    const { writer, db, tx } = setup({ phone: guardian() });
    const result = await writer.resolve(
      db,
      'school-1',
      input({ cnic: '35202-1234567-1' }),
      'actor',
    );
    expect(result.created).toBe(false);
    expect(tx.guardian.update).toHaveBeenCalledWith({
      where: { id: 'g-1' },
      data: { cnic: '3520212345671' },
    });
  });

  it('refuses a phone and CNIC of two different guardians', async () => {
    const { writer, db, tx } = setup({
      phone: guardian({ id: 'g-phone', name: 'Raza Ahmed' }),
      cnic: guardian({ id: 'g-cnic', name: 'Bilal Khan' }),
    });
    const error = await caught(
      writer.resolve(
        db,
        'school-1',
        input({ cnic: '3520212345671' }),
        'actor',
        'guardians.1.cnic',
      ),
    );
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('CONFLICT');
    expect(error.status).toBe(409);
    expect(error.message).toMatch(/belongs to Bilal Khan/);
    expect(error.message).toMatch(/belongs to Raza Ahmed/);
    expect(error.details).toEqual({ field: 'guardians.1.cnic' });
    expect(tx.guardian.create).not.toHaveBeenCalled();
  });

  it('refuses a new CNIC when the phone belongs to a guardian with another CNIC', async () => {
    const { writer, db, tx } = setup({
      phone: guardian({
        id: 'g-phone',
        name: 'Raza Ahmed',
        cnic: '1111111111111',
      }),
    });
    const error = await caught(
      writer.resolve(
        db,
        'school-1',
        input({ cnic: '3520212345671' }),
        'actor',
        'guardians.0.cnic',
      ),
    );
    expect(error.status).toBe(409);
    expect(error.message).toMatch(/belongs to Raza Ahmed/);
    expect(error.details).toEqual({ field: 'guardians.0.cnic' });
    expect(tx.guardian.create).not.toHaveBeenCalled();
  });

  it('accepts phone and CNIC that point to the same guardian', async () => {
    const same = guardian({ cnic: '3520212345671' });
    const { writer, db } = setup({ phone: same, cnic: same });
    const result = await writer.resolve(
      db,
      'school-1',
      input({ cnic: '35202-1234567-1' }),
      'actor',
    );
    expect(result.guardian).toBe(same);
  });
});

describe('assertOnePrimary', () => {
  const entry = (phone: string, cnic?: string, isPrimary = false) => ({
    phone,
    cnic,
    isPrimary,
  });

  it('refuses two guardians with the same CNIC in any form', () => {
    expect(() =>
      assertOnePrimary([
        entry('03001234567', '35202-1234567-1', true),
        entry('03111111111', '3520212345671'),
      ]),
    ).toThrow('Guardians must have different CNICs');
  });

  it('allows guardians without a CNIC', () => {
    expect(() =>
      assertOnePrimary([
        entry('03001234567', undefined, true),
        entry('03111111111'),
      ]),
    ).not.toThrow();
  });
});
