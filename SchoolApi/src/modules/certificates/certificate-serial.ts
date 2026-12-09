import { randomInt } from 'node:crypto';
import type { CertificateType } from '../../generated/prisma/client';
import { formatNumber } from '../../core/sequences/sequence.service';

/** Sequence counter per school, type and year. */
export const certificateSequenceKey = (
  schoolId: string,
  type: CertificateType,
  year: number,
): string => `cert:${schoolId}:${type}:${year}`;

// No 0/O, 1/I/L: the code is typed by hand from a printed certificate.
const CHECK_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CHECK_LENGTH = 6;

/** Random check code that makes a serial unguessable (audit S16 / D3). */
export function certificateCheckCode(): string {
  let code = '';
  for (let i = 0; i < CHECK_LENGTH; i++)
    code += CHECK_ALPHABET[randomInt(CHECK_ALPHABET.length)];
  return code;
}

/**
 * `CERT-SCHOOL_LEAVING-2026-0001-K7QM2X`. The sequence alone could be walked
 * on the public verify endpoint, so new serials carry a random check code
 * (audit S16 / D3). Serials issued before it (no suffix) still verify, as the
 * lookup is by the exact stored serial.
 */
export const certificateSerial = (
  type: CertificateType,
  year: number,
  seq: number,
  check: string = certificateCheckCode(),
): string => `${formatNumber(`CERT-${type}`, year, seq)}-${check}`;
