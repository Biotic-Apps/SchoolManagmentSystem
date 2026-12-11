import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/** Wrong codes allowed against one reset message before it stops working. */
export const RESET_CODE_MAX_ATTEMPTS = 5;

export function newResetCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Salted with the row id so equal codes never share a hash. */
export function hashResetCode(rowId: string, code: string): string {
  return createHash('sha256').update(`${rowId}:${code}`).digest('hex');
}

export function resetCodeMatches(
  storedHash: string,
  rowId: string,
  code: string,
): boolean {
  const left = Buffer.from(storedHash);
  const right = Buffer.from(hashResetCode(rowId, code));
  return left.length === right.length && timingSafeEqual(left, right);
}
