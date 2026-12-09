import {
  certificateCheckCode,
  certificateSequenceKey,
  certificateSerial,
} from './certificate-serial';

describe('certificate serial', () => {
  it('formats CERT-{TYPE}-{YEAR}-{SEQ}-{CHECK} with a 4-digit sequence', () => {
    expect(certificateSerial('SCHOOL_LEAVING', 2026, 7, 'K7QM2X')).toBe(
      'CERT-SCHOOL_LEAVING-2026-0007-K7QM2X',
    );
    expect(certificateSerial('CHARACTER', 2026, 12345, 'ABCDEF')).toBe(
      'CERT-CHARACTER-2026-12345-ABCDEF',
    );
  });

  it('adds a random, unambiguous check code by default (audit S16)', () => {
    const serial = certificateSerial('CHARACTER', 2026, 1);
    expect(serial).toMatch(/^CERT-CHARACTER-2026-0001-[A-HJKMNP-Z2-9]{6}$/);
    const codes = new Set(
      Array.from({ length: 50 }, () => certificateCheckCode()),
    );
    expect(codes.size).toBeGreaterThan(45);
  });

  it('keys the counter per school, type and year', () => {
    expect(certificateSequenceKey('s1', 'TRANSFER', 2027)).toBe(
      'cert:s1:TRANSFER:2027',
    );
  });
});
