import { assertPasswordPolicy, passwordRules } from './password-policy';
import { generateTemporaryPassword } from './temporary-password';

const ok = (
  password: string,
  policy?: Parameters<typeof assertPasswordPolicy>[1],
) => expect(() => assertPasswordPolicy(password, policy)).not.toThrow();
const bad = (
  password: string,
  policy?: Parameters<typeof assertPasswordPolicy>[1],
) => expect(() => assertPasswordPolicy(password, policy)).toThrow();

describe('assertPasswordPolicy', () => {
  it('applies the baseline by default', () => {
    ok('Start@1234x');
    bad('Short1@');
    bad('NoDigits@Here');
    bad('1234567@890');
    bad('x'.repeat(120) + '@123456789');
  });

  it('requires a letter, a number and a special character', () => {
    bad('Start1234x');
    bad('Start@abcd');
    bad('@1234567890');
    ok('Start 1234x');
    ok('start-1234');
  });

  it('rejects common passwords regardless of case', () => {
    bad('Password123');
    bad('PAKISTAN@123');
    bad('P@ssw0rd');
  });

  it('rejects common words dressed up with digits and symbols', () => {
    bad('password1!');
    bad('P@ssw0rd!2026');
    bad('Pakistan#2030');
    bad('Abc@12345678');
    bad('#School2026');
    ok('Kamran@2026');
    ok('Blue-Lantern7');
  });

  it('honours a longer minimum length', () => {
    const policy = { minLength: 12, requireDigit: true };
    bad('Start@1234x', policy);
    ok('Start@1234xy', policy);
  });

  it('never goes below the baseline length', () => {
    bad('Ab@1234', { minLength: 4, requireDigit: true });
  });

  it('keeps the number rule even when a school turned requireDigit off', () => {
    const policy = { minLength: 10, requireDigit: false };
    bad('Correct@Horse', policy);
    ok('Correct@Horse1', policy);
  });

  it('describes the rule', () => {
    expect(passwordRules({ minLength: 10, requireDigit: false })).toBe(
      'At least 10 characters with at least one letter, one number and one special character (e.g. @ # $ %)',
    );
  });
});

describe('generateTemporaryPassword', () => {
  it('always satisfies the baseline policy', () => {
    for (let i = 0; i < 200; i++) ok(generateTemporaryPassword());
  });
});
