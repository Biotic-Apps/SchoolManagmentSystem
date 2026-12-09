import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  PublicApplicationInputDto,
  PublicApplicationStatusQueryDto,
} from './public-admission.dto';

const failed = (cls: new () => object, body: object) =>
  validateSync(plainToInstance(cls, body)).map((e) => e.property);

describe('public admission DTOs', () => {
  it('refuses non-UUID branch, session and class ids (400, not 500)', () => {
    const props = failed(PublicApplicationInputDto, {
      branchId: 'x',
      sessionId: 'x',
      classId: 'x',
    });
    expect(props).toEqual(
      expect.arrayContaining(['branchId', 'sessionId', 'classId']),
    );
  });

  it('accepts a real application number and a formatted phone', () => {
    for (const guardianPhone of [
      '03001234567',
      '0300-1234567',
      '+92 300 123 4567',
    ]) {
      expect(
        failed(PublicApplicationStatusQueryDto, {
          applicationNo: 'APP-2026-0003',
          guardianPhone,
        }),
      ).toEqual([]);
    }
  });

  it('refuses a blank number and a phone without enough digits', () => {
    expect(
      failed(PublicApplicationStatusQueryDto, {
        applicationNo: '   ',
        guardianPhone: '12-34',
      }),
    ).toEqual(['applicationNo', 'guardianPhone']);
  });

  // Audit W13: the public form's nested guardian/child rules reject junk
  // phones and CNICs with a 400, and the idempotency key must be a UUID.
  const base = {
    branchId: '0190b0b0-0000-7000-8000-000000000001',
    sessionId: '0190b0b0-0000-7000-8000-000000000002',
    classId: '0190b0b0-0000-7000-8000-000000000003',
    child: {
      firstName: 'Ali',
      lastName: 'Khan',
      dob: '2019-04-01',
      gender: 'MALE',
    },
    guardians: [
      {
        name: 'Imran Khan',
        relation: 'FATHER',
        phone: '0300-1234567',
        cnic: '35202-1234567-1',
        isPrimary: true,
      },
    ],
  };

  it('accepts a well-formed public application', () => {
    expect(
      failed(PublicApplicationInputDto, {
        ...base,
        clientRequestId: '0190b0b0-0000-7000-8000-0000000000aa',
      }),
    ).toEqual([]);
  });

  it('refuses a non-numeric guardian phone, a short CNIC and a non-UUID request id', () => {
    const errors = validateSync(
      plainToInstance(PublicApplicationInputDto, {
        ...base,
        guardians: [{ ...base.guardians[0], phone: 'abc', cnic: '12345' }],
        clientRequestId: 'twice',
      }),
    );
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['guardians', 'clientRequestId']),
    );
    const guardian = errors
      .find((e) => e.property === 'guardians')!
      .children![0].children!.map((e) => e.property);
    expect(guardian).toEqual(expect.arrayContaining(['phone', 'cnic']));
  });
});
