import {
  guardianPhoneMatches,
  maskName,
  phoneKey,
} from './public-status-lookup';

describe('public status lookup', () => {
  it('matches a guardian phone in any common format', () => {
    const guardians = [{ name: 'Ali', phone: '+923001234567' }];
    expect(guardianPhoneMatches(guardians, '0300-1234567')).toBe(true);
    expect(guardianPhoneMatches(guardians, '+92 300 1234567')).toBe(true);
  });

  it('refuses a wrong, short or missing phone', () => {
    const guardians = [{ phone: '+923001234567' }];
    expect(guardianPhoneMatches(guardians, '03001234568')).toBe(false);
    expect(guardianPhoneMatches(guardians, '123')).toBe(false);
    expect(guardianPhoneMatches([{ name: 'no phone' }], '03001234567')).toBe(
      false,
    );
    expect(guardianPhoneMatches(null, '03001234567')).toBe(false);
  });

  it('phoneKey keeps the last 10 digits', () => {
    expect(phoneKey('+92 (300) 123-4567')).toBe('3001234567');
    expect(phoneKey(42)).toBeNull();
  });

  it('masks the child name to initials', () => {
    expect(maskName('Ayesha  Khan')).toBe('A***** K***');
    expect(maskName('Al')).toBe('A**');
    expect(maskName('Ayesha Khan')).not.toContain('yesha');
  });
});
