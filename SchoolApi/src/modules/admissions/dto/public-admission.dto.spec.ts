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
});
