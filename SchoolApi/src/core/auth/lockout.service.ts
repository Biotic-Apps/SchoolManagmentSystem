import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { CacheStore } from '../cache/cache-store';
import { AppError } from '../common/errors/app-error';
import { ErrorCode } from '../common/errors/error-code.enum';
import {
  LOCKOUT_MINUTES,
  lockoutUntil,
  MAX_ACCOUNT_FAILED_LOGINS,
  MAX_FAILED_LOGINS,
  MAX_SECOND_FACTOR_FAILURES,
  SOURCE_FAILURE_MEMORY_MS,
} from './lockout-policy';
import { UserAccountRepository } from './user-account.repository';

const locked = (until: string, message = 'Account temporarily locked') =>
  new AppError(ErrorCode.ACCOUNT_LOCKED, message, { lockedUntil: until });

/**
 * Account lockout (security.md §1). Wrong passwords and wrong 2FA codes (only
 * reachable after a correct first factor) share the counters. Email sign-in
 * codes do NOT count here: they have their own per-email limit (otp-code.ts),
 * so knowing an email cannot lock an account.
 *
 * Sign-in failures (with a client IP) lock per source: 5 failures from one IP
 * lock that IP out of the account for 15 min, while the account-wide lock
 * needs MAX_ACCOUNT_FAILED_LOGINS failures (audit S14: a stranger must not be
 * able to keep the super admin locked out from one address). Failures without
 * an IP (authenticated re-checks: change password, profile email/phone, 2FA
 * settings) have their OWN 5-failure counter in the cache, separate from
 * failedLoginCount, so strangers' sign-in failures cannot push the owner over
 * the re-check threshold with a single typo. Reaching it locks the account.
 */
@Injectable()
export class LockoutService {
  constructor(
    private readonly users: UserAccountRepository,
    private readonly audit: AuditService,
    private readonly cache: CacheStore,
  ) {}

  /** Account-wide lock. */
  assertNotLocked(user: { lockedUntil: Date | null }, now = new Date()): void {
    if (user.lockedUntil && user.lockedUntil > now) {
      throw locked(user.lockedUntil.toISOString());
    }
  }

  /** Lock of this client IP for this account (audit S14). */
  async assertSourceNotLocked(
    userId: string,
    ip: string,
    now = new Date(),
  ): Promise<void> {
    const until = await this.cache.get<string>(
      `${this.sourceKey(userId, ip)}:lock`,
    );
    if (until && new Date(until) > now) throw locked(until);
  }

  /**
   * Records a failure and throws INVALID_CREDENTIALS or ACCOUNT_LOCKED. With
   * `ip`, the failure counts toward that source's lock and toward the higher
   * account-wide threshold.
   */
  async registerFailure(
    userId: string,
    message = 'Invalid credentials',
    ip?: string,
  ): Promise<never> {
    if (ip === undefined) return this.registerRecheckFailure(userId, message);
    const failures = await this.users.incrementFailures(userId);
    const threshold = MAX_ACCOUNT_FAILED_LOGINS;
    if (failures >= threshold) {
      const until = lockoutUntil(new Date());
      if (await this.users.lock(userId, threshold, until)) {
        // recordNow: the request fails, so staged entries would be dropped.
        await this.audit.recordNow({
          action: 'auth.account_locked',
          entityType: 'User',
          entityId: userId,
          actorId: userId,
          after: { lockedUntil: until.toISOString(), scope: 'account' },
        });
      }
      throw locked(until.toISOString(), 'Too many failed attempts');
    }
    await this.registerSourceFailure(userId, ip);
    throw new AppError(ErrorCode.INVALID_CREDENTIALS, message);
  }

  /**
   * Wrong current password / code from a signed-in user. Counted apart from
   * failedLoginCount (which strangers can raise from the sign-in form) so only
   * the token holder's own mistakes reach the 5-failure account lock.
   */
  private async registerRecheckFailure(
    userId: string,
    message: string,
  ): Promise<never> {
    const key = `auth:lockout:${userId}:recheck:failures`;
    const { count } = await this.cache.increment(key, SOURCE_FAILURE_MEMORY_MS);
    if (count < MAX_FAILED_LOGINS) {
      throw new AppError(ErrorCode.INVALID_CREDENTIALS, message);
    }
    await this.cache.del(key);
    const until = lockoutUntil(new Date());
    // Threshold 0: the lock is decided by the re-check counter above.
    await this.users.lock(userId, 0, until);
    await this.audit.recordNow({
      action: 'auth.account_locked',
      entityType: 'User',
      entityId: userId,
      actorId: userId,
      after: { lockedUntil: until.toISOString(), scope: 'recheck' },
    });
    throw locked(until.toISOString(), 'Too many failed attempts');
  }

  /** Account-wide pause of 2FA sign-in after repeated wrong codes. */
  async assertSecondFactorNotLocked(
    userId: string,
    now = new Date(),
  ): Promise<void> {
    const until = await this.cache.get<string>(
      `auth:lockout:${userId}:2fa:lock`,
    );
    if (until && new Date(until) > now) throw locked(until);
  }

  /**
   * Counts a wrong 2FA code across every source. Does not throw unless the
   * pause starts; call registerFailure afterwards for the usual answer.
   */
  async registerSecondFactorFailure(userId: string): Promise<void> {
    const key = `auth:lockout:${userId}:2fa`;
    const { count } = await this.cache.increment(
      `${key}:failures`,
      SOURCE_FAILURE_MEMORY_MS,
    );
    if (count < MAX_SECOND_FACTOR_FAILURES) return;
    const until = lockoutUntil(new Date()).toISOString();
    await this.cache.set(`${key}:lock`, until, LOCKOUT_MINUTES * 60);
    await this.cache.del(`${key}:failures`);
    await this.audit.recordNow({
      action: 'auth.account_locked',
      entityType: 'User',
      entityId: userId,
      actorId: userId,
      after: { lockedUntil: until, scope: 'second-factor' },
    });
    throw locked(until, 'Too many failed attempts');
  }

  /** A successful 2FA sign-in restarts the account-wide code count. */
  async clearSecondFactor(userId: string): Promise<void> {
    await this.cache.del(`auth:lockout:${userId}:2fa:failures`);
  }

  /** A successful sign-in from this source restarts its failure count. */
  async clearSource(userId: string, ip: string): Promise<void> {
    await this.cache.del(`${this.sourceKey(userId, ip)}:failures`);
  }

  /** Admin unlock: lifts every per-source lock of the account too. */
  async clearAllSources(userId: string): Promise<void> {
    await this.cache.delByPrefix(`auth:lockout:${userId}:`);
  }

  private async registerSourceFailure(
    userId: string,
    ip: string,
  ): Promise<void> {
    const key = this.sourceKey(userId, ip);
    const { count } = await this.cache.increment(
      `${key}:failures`,
      SOURCE_FAILURE_MEMORY_MS,
    );
    if (count < MAX_FAILED_LOGINS) return;
    const until = lockoutUntil(new Date()).toISOString();
    await this.cache.set(`${key}:lock`, until, LOCKOUT_MINUTES * 60);
    await this.cache.del(`${key}:failures`);
    await this.audit.recordNow({
      action: 'auth.account_locked',
      entityType: 'User',
      entityId: userId,
      actorId: userId,
      after: { lockedUntil: until, scope: 'source' },
    });
    throw locked(until, 'Too many failed attempts');
  }

  private sourceKey(userId: string, ip: string): string {
    const digest = createHash('sha256')
      .update(ip)
      .digest('base64url')
      .slice(0, 22);
    return `auth:lockout:${userId}:${digest}`;
  }
}
