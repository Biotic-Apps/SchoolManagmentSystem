import { invalid } from '../../common/errors/errors';
import {
  BASELINE_PASSWORD_POLICY,
  type PasswordPolicy,
} from '../../school-settings/school-policies';

/**
 * Common words people build passwords from. A password whose letters (with
 * @→a, 0→o, $→s, 3→e read back) are only one of these, plus digits and
 * symbols, is refused: "password1!", "P@ssw0rd#2026", "Pakistan@123"
 * (live QA: only exact matches were blocked, so "password1!" passed).
 */
const COMMON_WORDS = new Set([
  'a',
  'ab',
  'abc',
  'abcd',
  'abcde',
  'abcdef',
  'pass',
  'passw',
  'password',
  'passwrd',
  'pasword',
  'qwerty',
  'qwertyuiop',
  'asdf',
  'asdfgh',
  'zxcvbn',
  'letmein',
  'welcome',
  'admin',
  'administrator',
  'iloveyou',
  'pakistan',
  'school',
  'eschool',
  'test',
  'user',
  'login',
  'secret',
  'teacher',
  'student',
  'principal',
  'parent',
]);

const LEET: Record<string, string> = { '@': 'a', '0': 'o', $: 's', '3': 'e' };

/** True when the password is a common word dressed up with digits and symbols. */
export function isCommonPassword(password: string): boolean {
  const lower = password.toLowerCase();
  const letters = lower.replace(/[^a-z]/g, '');
  // "p@ssw0rd" inside "P@ssw0rd!2026": read the symbols between the letters back.
  const core = lower.replace(/^[^a-z]+/, '').replace(/[^a-z]+$/, '');
  const unLeet = core
    .replace(/[@0$3]/g, (ch) => LEET[ch])
    .replace(/[^a-z]/g, '');
  return COMMON_WORDS.has(letters) || COMMON_WORDS.has(unLeet);
}

const MAX_LENGTH = 128;

/** Anything that is not a letter or a digit, e.g. @ # $ % & * ! ? - _ */
const SPECIAL = /[^A-Za-z0-9]/;

export const PASSWORD_RULES =
  'At least 8 characters with at least one letter, one number and one special character (e.g. @ # $ %)';

/** Human-readable rule for a policy, e.g. "At least 10 characters ...". */
export function passwordRules(policy: PasswordPolicy): string {
  const min = Math.max(policy.minLength, BASELINE_PASSWORD_POLICY.minLength);
  return `At least ${min} characters with at least one letter, one number and one special character (e.g. @ # $ %)`;
}

/**
 * security.md §1 + the school's passwordPolicy: never weaker than the
 * baseline length of 8; a letter, a number and a special character are
 * always required (owner rule 2026-12-11; the school's requireDigit switch
 * can no longer turn the number off); not a common password.
 */
export function assertPasswordPolicy(
  password: string,
  policy: PasswordPolicy = BASELINE_PASSWORD_POLICY,
): void {
  const min = Math.max(policy.minLength, BASELINE_PASSWORD_POLICY.minLength);
  const valid =
    password.length >= min &&
    password.length <= MAX_LENGTH &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password) &&
    SPECIAL.test(password);
  if (!valid) throw invalid(`Password rule: ${passwordRules(policy)}`);
  if (isCommonPassword(password)) {
    throw invalid('Password is too common');
  }
}
