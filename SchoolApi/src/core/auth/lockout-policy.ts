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
 * IP (change password, 2FA settings) keep the old 5-failure account lock.
 */
export const MAX_ACCOUNT_FAILED_LOGINS = 20;
/** How long per-source failures are remembered without a lock. */
export const SOURCE_FAILURE_MEMORY_MS = 60 * 60_000;

export function lockoutUntil(now: Date): Date {
  return new Date(now.getTime() + LOCKOUT_MINUTES * 60_000);
}
