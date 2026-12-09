import { randomInt, timingSafeEqual } from 'node:crypto';

/** phase6-contract §B: 6 digits, 5 minutes, 5 attempts, 60 s resend cooldown. */
export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 60;
/**
 * Email-code lock (separate from the account lockout, so a stranger who only
 * knows an email cannot block the parent's password sign-in): this many wrong
 * codes for one email within the window stop new codes and verification for
 * that email until the window passes.
 */
export const OTP_LOCK_FAILURES = 10;
export const OTP_LOCK_WINDOW_MS = 30 * 60_000;
/**
 * Daily caps per email (audit S12): the 30-minute lock alone still allowed
 * ~480 guesses a day per parent, and a code mail every 60 s. Past either cap
 * no code is issued or accepted for the email until the rolling 24 h window
 * passes; the parent can still sign in with their password meanwhile.
 */
export const OTP_DAILY_WINDOW_MS = 24 * 60 * 60_000;
export const OTP_DAILY_FAILURES = 30;
export const OTP_DAILY_CODES = 10;

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Spaces are ignored; anything but 6 digits can never match. */
export function normalizeOtpCode(input: string): string | null {
  const value = input.replace(/\s/g, '');
  return /^\d{6}$/.test(value) ? value : null;
}

/** HMAC input: the row id binds the code to one issued row. */
export const otpHashInput = (id: string, code: string) =>
  `login-otp:${id}:${code}`;

/** Constant-time comparison of two hex hashes. */
export function sameHash(a: string | null, b: string): boolean {
  if (a === null || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
