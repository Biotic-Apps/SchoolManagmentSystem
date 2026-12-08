import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CacheStore } from '../cache/cache-store';
import { AppError } from '../common/errors/app-error';
import { ErrorCode } from '../common/errors/error-code.enum';
import { parseIdentifier } from './identifier';
import {
  LOCKOUT_MINUTES,
  lockoutUntil,
  MAX_FAILED_LOGINS,
} from './lockout-policy';

/** How long failures of an unknown identifier are remembered without a lock. */
const FAILURE_MEMORY_MS = 24 * 60 * 60_000;

/**
 * Lockout for identifiers that match no account, so sign-in answers the same
 * whether an account exists or not: the same failure counting, the same
 * ACCOUNT_LOCKED after MAX_FAILED_LOGINS tries, with the same messages and
 * lock length as LockoutService. Kept in the shared cache under a hash of the
 * normalised identifier (never stored in clear).
 */
@Injectable()
export class UnknownAccountLockout {
  constructor(private readonly cache: CacheStore) {}

  async assertNotLocked(identifier: string, now = new Date()): Promise<void> {
    const until = await this.cache.get<string>(`${this.key(identifier)}:lock`);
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

  /** Records a failure and throws INVALID_CREDENTIALS or ACCOUNT_LOCKED. */
  async registerFailure(identifier: string): Promise<never> {
    const key = this.key(identifier);
    const { count } = await this.cache.increment(
      `${key}:failures`,
      FAILURE_MEMORY_MS,
    );
    if (count >= MAX_FAILED_LOGINS) {
      const until = lockoutUntil(new Date()).toISOString();
      await this.cache.set(`${key}:lock`, until, LOCKOUT_MINUTES * 60);
      // Counter restarts after the lock, like UserAccountRepository.lock.
      await this.cache.del(`${key}:failures`);
      throw new AppError(ErrorCode.ACCOUNT_LOCKED, 'Too many failed attempts', {
        lockedUntil: until,
      });
    }
    throw new AppError(ErrorCode.INVALID_CREDENTIALS, 'Invalid credentials');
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
