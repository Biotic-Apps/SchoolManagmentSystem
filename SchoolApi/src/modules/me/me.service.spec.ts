import type { AuditService } from '../../core/audit/audit.service';
import type { LockoutService } from '../../core/auth/lockout.service';
import type { PasswordHasher } from '../../core/auth/password/password-hasher';
import type { UserAuthPolicyService } from '../../core/auth/policy/user-auth-policy.service';
import type { SessionsService } from '../../core/auth/sessions/sessions.service';
import type { TwoFactorService } from '../../core/auth/two-factor/two-factor.service';
import { ErrorCode } from '../../core/common/errors/error-code.enum';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { UrlSigner } from '../../core/files/url-signer';
import type { AccessCache } from '../../core/rbac/access/access-cache';
import type { MeRepository } from './me.repository';
import { MeService } from './me.service';

const USER = { id: 'u1', sessionId: 'fam1' } as AuthUser;
const PROFILE = {
  id: 'u1',
  name: 'Ayesha',
  email: 'ayesha@school.pk',
  phone: '+923001234567',
  mustChangePassword: false,
};

function setup(profile = PROFILE, passwordOk = true, taken = false) {
  const repository = {
    findUser: jest.fn().mockResolvedValue(profile),
    contactsTaken: jest.fn().mockResolvedValue({ email: taken, phone: false }),
    credentials: jest
      .fn()
      .mockResolvedValue({ passwordHash: 'hash', lockedUntil: null }),
    updateUser: jest
      .fn()
      .mockImplementation((_id: string, data: object) =>
        Promise.resolve({ ...profile, ...data }),
      ),
  };
  const hasher = { verify: jest.fn().mockResolvedValue(passwordOk) };
  const lockout = {
    assertNotLocked: jest.fn(),
    registerFailure: jest.fn().mockRejectedValue({
      code: ErrorCode.INVALID_CREDENTIALS,
    }),
  };
  const sessions = { revokeAllForUser: jest.fn() };
  const service = new MeService(
    repository as unknown as MeRepository,
    {} as AccessCache,
    {} as UrlSigner,
    { stage: jest.fn() } as unknown as AuditService,
    {} as TwoFactorService,
    {} as UserAuthPolicyService,
    hasher as unknown as PasswordHasher,
    lockout as unknown as LockoutService,
    sessions as unknown as SessionsService,
  );
  return { service, repository, hasher, lockout, sessions };
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: { code?: string }) => error.code,
  );

describe('MeService.update (audit S15)', () => {
  it('changes the name without a password', async () => {
    const { service, repository, hasher, sessions } = setup();
    await service.update(USER, {
      name: 'Ayesha K',
      email: 'Ayesha@School.pk',
      phone: '+92 300 1234567',
    });
    expect(hasher.verify).not.toHaveBeenCalled();
    expect(repository.updateUser).toHaveBeenCalled();
    expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('treats a stored mixed-case email and formatted phone as unchanged', async () => {
    const { service, repository, hasher, sessions } = setup({
      ...PROFILE,
      email: 'Ayesha@School.pk',
      phone: '+92 300 1234567',
    });
    await service.update(USER, {
      name: 'Ayesha K',
      email: 'Ayesha@School.pk',
      phone: '+92 300 1234567',
    });
    expect(hasher.verify).not.toHaveBeenCalled();
    expect(repository.updateUser).toHaveBeenCalledWith('u1', {
      name: 'Ayesha K',
      email: undefined,
      phone: undefined,
    });
    expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('requires the current password to change the login email', async () => {
    const { service, repository } = setup();
    expect(await codeOf(service.update(USER, { email: 'new@x.pk' }))).toBe(
      ErrorCode.VALIDATION_FAILED,
    );
    expect(repository.updateUser).not.toHaveBeenCalled();
  });

  it('counts a wrong current password toward the lockout', async () => {
    const { service, repository, lockout } = setup(PROFILE, false);
    expect(
      await codeOf(
        service.update(USER, { phone: '+923009999999', currentPassword: 'x' }),
      ),
    ).toBe(ErrorCode.INVALID_CREDENTIALS);
    expect(lockout.registerFailure).toHaveBeenCalledWith(
      'u1',
      'Current password is incorrect',
    );
    expect(repository.updateUser).not.toHaveBeenCalled();
  });

  it('changes the contact with the right password and signs out other devices', async () => {
    const { service, repository, sessions } = setup();
    await service.update(USER, {
      email: 'new@x.pk',
      currentPassword: 'right',
    });
    expect(repository.updateUser).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ email: 'new@x.pk' }),
    );
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith('u1', {
      exceptFamilyId: 'fam1',
    });
  });

  it('puts an email used by another account on the email field', async () => {
    const { service, repository } = setup(PROFILE, true, true);
    const error = await service
      .update(USER, { email: 'taken@x.pk', currentPassword: 'right' })
      .catch((e: { code: string; details: unknown }) => e);
    expect(error).toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
      details: [
        {
          field: 'email',
          message: 'This email is already used by another account',
        },
      ],
    });
    expect(repository.contactsTaken).toHaveBeenCalledWith('u1', {
      email: 'taken@x.pk',
      phone: undefined,
    });
    expect(repository.updateUser).not.toHaveBeenCalled();
  });

  it('does not look up a taken contact before the password is checked', async () => {
    const { service, repository } = setup(PROFILE, false, true);
    expect(
      await codeOf(
        service.update(USER, { email: 'taken@x.pk', currentPassword: 'x' }),
      ),
    ).toBe(ErrorCode.INVALID_CREDENTIALS);
    expect(repository.contactsTaken).not.toHaveBeenCalled();
  });

  it('refuses a contact change on a temporary password', async () => {
    const { service } = setup({ ...PROFILE, mustChangePassword: true });
    expect(
      await codeOf(
        service.update(USER, { email: 'new@x.pk', currentPassword: 'temp' }),
      ),
    ).toBe(ErrorCode.FORBIDDEN);
  });
});
