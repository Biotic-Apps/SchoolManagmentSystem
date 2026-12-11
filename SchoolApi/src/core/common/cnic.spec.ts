import { cnicForms, normalizeCnic } from './cnic';

describe('normalizeCnic', () => {
  it('keeps the 13 digits whatever the dashes and spaces', () => {
    expect(normalizeCnic('35202-1234567-1')).toBe('3520212345671');
    expect(normalizeCnic(' 3520212345671 ')).toBe('3520212345671');
    expect(normalizeCnic('35202 1234567 1')).toBe('3520212345671');
  });

  it('returns null for blanks and numbers that are not 13 digits', () => {
    expect(normalizeCnic(undefined)).toBeNull();
    expect(normalizeCnic('')).toBeNull();
    expect(normalizeCnic('35202-123456-1')).toBeNull();
    expect(normalizeCnic('35202-12345a7-1')).toBeNull();
  });
});

describe('cnicForms', () => {
  it('lists the forms older screens and imports stored', () => {
    expect(cnicForms('35202-1234567-1')).toEqual([
      '3520212345671',
      '35202-1234567-1',
      '35202-12345671',
      '352021234567-1',
    ]);
  });

  it('is empty without a valid CNIC', () => {
    expect(cnicForms(null)).toEqual([]);
    expect(cnicForms('123')).toEqual([]);
  });
});
