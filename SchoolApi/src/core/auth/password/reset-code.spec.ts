import { PasswordService } from './password.service';
import {
  RESET_CODE_MAX_ATTEMPTS,
  hashResetCode,
  newResetCode,
  resetCodeMatches,
} from './reset-code';

describe('reset code', () => {
  it('is always six digits', () => {
    for (let i = 0; i < 200; i++) expect(newResetCode()).toMatch(/^\d{6}$/);
  });

  it('matches only the same code on the same row', () => {
    const hash = hashResetCode('row-1', '123456');
    expect(resetCodeMatches(hash, 'row-1', '123456')).toBe(true);
    expect(resetCodeMatches(hash, 'row-1', '123457')).toBe(false);
    expect(resetCodeMatches(hash, 'row-2', '123456')).toBe(false);
  });
});

describe('PasswordService.resetWithCode', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'row-1',
    userId: 'u1',
    codeHash: hashResetCode('row-1', '654321'),
    attempts: 0,
    ...over,
  });

  function build(
    record: ReturnType<typeof row> | null,
    user: unknown = { id: 'u1' },
  ) {
    const prisma = {
      passwordResetToken: {
        findFirst: jest.fn().mockResolvedValue(record),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const users = {
      findByIdentifier: jest.fn().mockResolvedValue(user),
      setPassword: jest.fn(),
    };
    const hasher = { hash: jest.fn().mockResolvedValue('hashed') };
    const sessions = { revokeAllForUser: jest.fn() };
    const audit = { stage: jest.fn() };
    const policy = { assertForUser: jest.fn() };
    const service = new PasswordService(
      prisma as never,
      users as never,
      hasher as never,
      {} as never,
      sessions as never,
      {} as never,
      {} as never,
      audit as never,
      {} as never,
      policy as never,
      {} as never,
    );
    return { service, prisma, users, sessions };
  }

  it('sets the password and signs out everywhere on the right code', async () => {
    const { service, users, sessions, prisma } = build(row());
    await service.resetWithCode('a@b.pk', '654321', 'New@Pass123');
    expect(users.setPassword).toHaveBeenCalledWith('u1', 'hashed', {
      mustChangePassword: false,
      bumpTokenVersion: true,
    });
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('u1');
    expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { usedAt: expect.any(Date) as Date } }),
    );
  });

  it('counts a wrong code and refuses', async () => {
    const { service, users, prisma } = build(row());
    await expect(
      service.resetWithCode('a@b.pk', '000000', 'New@Pass123'),
    ).rejects.toThrow(/wrong or has expired/);
    expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'row-1', usedAt: null },
      data: { attempts: { increment: 1 } },
    });
    expect(users.setPassword).not.toHaveBeenCalled();
  });

  it('refuses even the right code after too many wrong ones', async () => {
    const { service, users } = build(
      row({ attempts: RESET_CODE_MAX_ATTEMPTS }),
    );
    await expect(
      service.resetWithCode('a@b.pk', '654321', 'New@Pass123'),
    ).rejects.toThrow(/wrong or has expired/);
    expect(users.setPassword).not.toHaveBeenCalled();
  });

  it('answers the same for an unknown account', async () => {
    const { service } = build(null, null);
    await expect(
      service.resetWithCode('nobody@b.pk', '654321', 'New@Pass123'),
    ).rejects.toThrow(/wrong or has expired/);
  });
});
