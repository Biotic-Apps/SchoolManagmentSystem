import { randomBytes } from 'node:crypto';

/**
 * Public application reference: 12 random Crockford base32 characters
 * (60 bits, `K7Q4-M9XP-2H3D`). Given to the family instead of the
 * per-branch application number, which is a guessable sequence.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 12;

export function newPublicRef(): string {
  const bytes = randomBytes(LENGTH);
  let ref = '';
  for (const byte of bytes) ref += ALPHABET[byte & 31];
  return format(ref);
}

const format = (chars: string): string =>
  chars.match(/.{1,4}/g)?.join('-') ?? chars;

/**
 * Canonical form of a typed reference (case, spaces and dashes ignored;
 * O→0 and I/L→1 as Crockford reads them), or null when it can't be one.
 */
export function normalizePublicRef(input: string): string | null {
  const chars = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (chars.length !== LENGTH) return null;
  if ([...chars].some((c) => !ALPHABET.includes(c))) return null;
  return format(chars);
}
