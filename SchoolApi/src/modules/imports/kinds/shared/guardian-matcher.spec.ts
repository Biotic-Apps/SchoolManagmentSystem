import { GuardianMatcher } from './guardian-matcher';

const raza = {
  id: 'g-raza',
  userId: null,
  name: 'Raza Ahmed',
  phone: '+923001234567',
  cnic: '35202-1234567-1',
};
const bilal = {
  id: 'g-bilal',
  userId: 'u-bilal',
  name: 'Bilal Khan',
  phone: '03111111111',
  cnic: null,
};

describe('GuardianMatcher', () => {
  it('finds by CNIC in any form, else by phone in any form', () => {
    const matcher = new GuardianMatcher([raza, bilal]);
    expect(matcher.find('3520212345671', '+923339999999')?.id).toBe('g-raza');
    expect(matcher.find(null, '+923111111111')?.id).toBe('g-bilal');
    expect(matcher.find('3520299999991', '+923339999999')).toBeNull();
  });

  it('reports a CNIC and phone of two different guardians', () => {
    const matcher = new GuardianMatcher([raza, bilal]);
    expect(matcher.conflict('35202-1234567-1', '+923111111111')).toBe(
      'This CNIC belongs to Raza Ahmed, but the phone belongs to Bilal Khan',
    );
    expect(matcher.conflict('35202-1234567-1', '+923001234567')).toBeNull();
    expect(matcher.conflict(null, '+923111111111')).toBeNull();
  });

  it('reports a new CNIC on a phone whose guardian has another CNIC', () => {
    const matcher = new GuardianMatcher([raza, bilal]);
    expect(matcher.conflict('3520299999991', '+923001234567')).toBe(
      'The phone belongs to Raza Ahmed, whose CNIC on file is different',
    );
    // Bilal has no CNIC on file, so a new one is filled in, not refused.
    expect(matcher.conflict('3520299999991', '+923111111111')).toBeNull();
  });

  it('checks later rows against guardians the file creates or completes', () => {
    const matcher = new GuardianMatcher([bilal]);
    // Bilal gets this CNIC from the first row (phone match without a CNIC).
    matcher.record('row:2', 'Bilal Khan', '35202-7777777-1', '+923111111111');
    expect(matcher.find('3520277777771', null)?.id).toBe('g-bilal');
    // A new guardian from row 3 ...
    matcher.record('row:3', 'Sana Ali', '35202-8888888-1', '+923220000000');
    expect(matcher.find(null, '+923220000000')?.id).toBe('row:3');
    // ... whose CNIC row 4 pairs with Bilal's phone.
    expect(matcher.conflict('35202-8888888-1', '+923111111111')).toMatch(
      /belongs to Sana Ali, but the phone belongs to Bilal Khan/,
    );
  });
});
