import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CacheStore } from '../cache/cache-store';
import { AppError } from '../common/errors/app-error';
import { ErrorCode } from '../common/errors/error-code.enum';
import { parseIdentifier } from './identifier';
import {
  LOCKOUT_MINUTES,
  lockoutUntil,
  MAX_ACCOUNT_FAILED_LOGINS,
  MAX_FAILED_LOGINS,
  SOURCE_FAILURE_MEMORY_MS,
} from './lockout-policy';

/** How long failures of an unknown identifier are remembered without a lock. */
const FAILURE_MEMORY_MS = 24 * 60 * 60_000;

/**
 * Lockout for identifiers that match no account, so sign-in answers the same
 * whether an account exists or not: the same failure counting, the same
 * ACCOUNT_LOCKED after MAX_FAILED_LOGINS tries, with the same messages and
 * lock length as LockoutService. Kept in the shared cache under a hash of the
 * normalised identifier (never stored in clear). Mirrors LockoutService's
 * per-source lock (identifier + client IP, 5 failures) and its higher
 * identifier-wide lock (audit S14), so neither reveals whether an account exists.
 */
@Injectable()
export class UnknownAccountLockout {
  constructor(private readonly cache: CacheStore) {}

  /** Lock of this identifier from this client IP (checked before the password). */
  async assertNotLocked(
    identifier: string,
    ip: string,
    now = new Date(),
  ): Promise<void> {
    await this.assertUnlocked(
      `${this.key(identifier)}:${this.ipPart(ip)}`,
      now,
    );
  }

  /** Records a failure and throws INVALID_CREDENTIALS or ACCOUNT_LOCKED. */
  async registerFailure(identifier: string, ip: string): Promise<never> {
    const key = this.key(identifier);
    // Identifier-wide lock: checked after the password, like a real account's.
    await this.assertUnlocked(key, new Date());
    const wide = await this.cache.increment(
      `${key}:failures`,
      FAILURE_MEMORY_MS,
    );
    if (wide.count >= MAX_ACCOUNT_FAILED_LOGINS) {
      await this.lock(key);
    }
    const source = `${key}:${this.ipPart(ip)}`;
    const { count } = await this.cache.increment(
      `${source}:failures`,
      SOURCE_FAILURE_MEMORY_MS,
    );
    if (count >= MAX_FAILED_LOGINS) await this.lock(source);
    throw new AppError(ErrorCode.INVALID_CREDENTIALS, 'Invalid credentials');
  }

  private async assertUnlocked(prefix: string, now: Date): Promise<void> {
    const until = await this.cache.get<string>(`${prefix}:lock`);
    if (until && new Date(until) > now) {
      throw new AppError(
        ErrorCode.ACCOUNT_LOCKED,
        'Account temporarily locked',
        {
          lockedUntil: until,
        },
      );
    }
  }

  /** Locks `prefix` and restarts its counter, like LockoutService. */
  private async lock(prefix: string): Promise<never> {
    const until = lockoutUntil(new Date()).toISOString();
    await this.cache.set(`${prefix}:lock`, until, LOCKOUT_MINUTES * 60);
    await this.cache.del(`${prefix}:failures`);
    throw new AppError(ErrorCode.ACCOUNT_LOCKED, 'Too many failed attempts', {
      lockedUntil: until,
    });
  }

  private ipPart(ip: string): string {
    return createHash('sha256').update(ip).digest('base64url').slice(0, 22);
  }

  private key(identifier: string): string {
    const parsed = parseIdentifier(identifier);
    const subject = parsed.email
      ? `email:${parsed.email}`
      : parsed.admissionNo
        ? `adm:${parsed.admissionNo}`
        : `phone:${parsed.phone ?? ''}`;
    const digest = createHash('sha256')
      .update(subject)
      .digest('base64url')
      .slice(0, 32);
    return `auth:unknown-lockout:${digest}`;
  }
}
