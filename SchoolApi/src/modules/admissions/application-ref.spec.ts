import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { newPublicRef, normalizePublicRef } from './application-ref';
import { PublicApplicationStatusQueryDto } from './dto/public-admission.dto';

describe('application public reference', () => {
  it('is 12 random characters in groups of four', () => {
    const ref = newPublicRef();
    expect(ref).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/);
    expect(new Set(Array.from({ length: 50 }, newPublicRef)).size).toBe(50);
  });

  it('reads what people type back into the stored form', () => {
    expect(normalizePublicRef('k7q4 m9xp 2h3d')).toBe('K7Q4-M9XP-2H3D');
    expect(normalizePublicRef('K7Q4-M9XP-2H3D')).toBe('K7Q4-M9XP-2H3D');
    // Crockford: O is zero, I and L are one.
    expect(normalizePublicRef('OOOO-IIII-LLLL')).toBe('0000-1111-1111');
  });

  it('rejects anything that cannot be a reference', () => {
    expect(normalizePublicRef('APP-2026-0001')).toBeNull();
    expect(normalizePublicRef('K7Q4-M9XP-2H3')).toBeNull();
    expect(normalizePublicRef('K7Q4-M9XP-2H3U')).toBeNull();
  });
});

describe('PublicApplicationStatusQueryDto with a reference', () => {
  const errors = (body: object) =>
    validateSync(plainToInstance(PublicApplicationStatusQueryDto, body)).map(
      (e) => e.property,
    );

  it('needs no application number when a reference is given', () => {
    expect(
      errors({ reference: 'K7Q4-M9XP-2H3D', guardianPhone: '03001234567' }),
    ).toEqual([]);
  });

  it('needs a reference or a number', () => {
    expect(errors({ guardianPhone: '03001234567' })).toEqual(['applicationNo']);
    expect(errors({ reference: ' ', guardianPhone: '03001234567' })).toEqual([
      'reference',
    ]);
  });
});
