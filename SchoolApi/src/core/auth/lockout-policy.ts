/** Wrong attempts from one source (account + client IP) before that source is locked out. */
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
/**
 * Account-wide lock threshold for sign-in failures that carry a client IP
 * (audit S14). Five wrong passwords from anywhere used to lock the account,
 * so anyone who knew a principal's phone could keep them locked out. Now the
 * hard lock is per source; the account-wide lock needs this many failures
 * across sources (a distributed guessing attempt), and even then a correct
 * password plus a 2FA code still signs in. Authenticated re-checks without an
 * IP (change password, 2FA settings) lock the account after 5 failures on
 * their own counter (LockoutService), not on failedLoginCount.
 */
export const MAX_ACCOUNT_FAILED_LOGINS = 20;
/** How long per-source failures are remembered without a lock. */
export const SOURCE_FAILURE_MEMORY_MS = 60 * 60_000;
/**
 * Wrong 2FA codes across ALL sources before 2FA sign-in is paused for the
 * account. Only someone who already has the password can reach this, so it
 * cannot be used by strangers to lock the owner out, but it stops code
 * guessing from many addresses (one IPv6 /64 is plenty).
 */
export const MAX_SECOND_FACTOR_FAILURES = 10;

export function lockoutUntil(now: Date): Date {
  return new Date(now.getTime() + LOCKOUT_MINUTES * 60_000);
}
