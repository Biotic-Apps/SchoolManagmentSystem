import { mapSheet } from '../../validation/sheet';
import { GuardianMatcher } from '../shared/guardian-matcher';
import type { GuardianContext } from './guardian-context';
import { GuardianValidator } from './guardian-validator';

const HEADER = ['Admission no', 'Name', 'Relation', 'Phone', 'CNIC'];

function run(lines: string[][]) {
  const validator = new GuardianValidator();
  const sheet = mapSheet([HEADER, ...lines], validator.columns);
  const rows = sheet.rows.map((row) => validator.parse(row));
  const ctx: GuardianContext = {
    students: new Map([
      ['ESC-1', { id: 's-1', hasPrimary: true, guardianIds: new Set() }],
      ['ESC-2', { id: 's-2', hasPrimary: true, guardianIds: new Set() }],
    ]),
    guardians: new GuardianMatcher([
      {
        id: 'g-raza',
        userId: null,
        name: 'Raza Ahmed',
        phone: '+923001234567',
        cnic: '35202-1234567-1',
      },
      {
        id: 'g-bilal',
        userId: null,
        name: 'Bilal Khan',
        phone: '+923111111111',
        cnic: null,
      },
    ]),
    usersByPhone: new Map(),
    usersByEmail: new Map(),
    guardianByUser: new Map(),
  };
  validator.check(rows, ctx);
  return rows;
}

describe('GuardianValidator CNIC checks', () => {
  it('flags a CNIC of another guardian than the phone', () => {
    const rows = run([
      ['ESC-1', 'Bilal Khan', 'FATHER', '03111111111', '3520212345671'],
    ]);
    expect(rows[0].errors).toEqual([
      expect.objectContaining({
        column: 'CNIC',
        message:
          'This CNIC belongs to Raza Ahmed, but the phone belongs to Bilal Khan',
      }),
    ]);
  });

  it('accepts a known CNIC under a new phone (the guardian is reused)', () => {
    const rows = run([
      ['ESC-1', 'Raza Ahmed', 'FATHER', '03339999999', '35202-1234567-1'],
    ]);
    expect(rows[0].errors).toEqual([]);
  });

  it('flags a CNIC the file gives to one guardian and pairs with another phone', () => {
    const rows = run([
      ['ESC-1', 'Sana Ali', 'MOTHER', '03220000000', '35202-8888888-1'],
      ['ESC-2', 'Sana Ali', 'MOTHER', '03111111111', '35202-8888888-1'],
    ]);
    expect(rows[0].errors).toEqual([]);
    expect(rows[1].errors.map((e) => e.column)).toEqual(['CNIC']);
  });
});
