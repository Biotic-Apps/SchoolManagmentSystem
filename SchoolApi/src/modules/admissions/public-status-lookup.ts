/**
 * Public application status lookup (no sign-in). The application number is a
 * per-branch sequence and therefore guessable, so it is never enough alone:
 * the caller must also give a guardian phone from the application (a second
 * factor only the family knows), scoped to the school's code. A wrong number,
 * wrong phone or wrong school all answer the same 404.
 */

import { normalizePublicRef } from './application-ref';

/** Digits only, last 10: `+92 300-1234567` and `03001234567` match. */
export function phoneKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-10) : null;
}

/** True when one of the application's guardians has this phone. */
export function guardianPhoneMatches(
  guardians: unknown,
  phone: string,
): boolean {
  const wanted = phoneKey(phone);
  if (!wanted || !Array.isArray(guardians)) return false;
  return guardians.some((g: unknown) => {
    if (!g || typeof g !== 'object') return false;
    return phoneKey((g as Record<string, unknown>).phone) === wanted;
  });
}

/** `Ayesha Khan` → `A***** K***`: enough to recognise, not to identify. */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0] + '*'.repeat(Math.max(word.length - 1, 2)))
    .join(' ');
}

/**
 * What to look an application up by: the random reference when given (a
 * malformed one matches nothing), else the legacy application number.
 */
export function statusLookupWhere(query: {
  reference?: string;
  applicationNo?: string;
}): { publicRef: string } | { applicationNo: string } | null {
  if (query.reference !== undefined) {
    const publicRef = normalizePublicRef(query.reference);
    return publicRef ? { publicRef } : null;
  }
  const applicationNo = query.applicationNo?.trim().toUpperCase();
  return applicationNo ? { applicationNo } : null;
}
