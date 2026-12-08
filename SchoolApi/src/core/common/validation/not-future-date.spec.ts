import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ChildInputDto } from '../../../modules/students/dto/child-input.dto';
import { UpdateStudentDto } from '../../../modules/students/dto/update-student.dto';
import { isNotFutureDate } from './not-future-date';

const NOW = new Date('2026-12-08T10:00:00Z');

describe('isNotFutureDate', () => {
  it('accepts today and past dates, refuses tomorrow', () => {
    expect(isNotFutureDate('2026-12-08', NOW)).toBe(true);
    expect(isNotFutureDate('2015-03-01', NOW)).toBe(true);
    expect(isNotFutureDate('2026-12-09', NOW)).toBe(false);
  });
});

describe('date of birth DTOs', () => {
  const future = '2999-01-01';
  const errorsOf = (cls: new () => object, body: object) =>
    validateSync(plainToInstance(cls, body)).flatMap((e) =>
      Object.values(e.constraints ?? {}),
    );

  it('ChildInputDto refuses a future dob', () => {
    const body = { firstName: 'A', lastName: 'B', dob: future, gender: 'MALE' };
    expect(errorsOf(ChildInputDto, body)).toContain(
      'dob cannot be in the future',
    );
    expect(errorsOf(ChildInputDto, { ...body, dob: '2018-05-01' })).toEqual([]);
  });

  it('UpdateStudentDto refuses a future dob', () => {
    expect(errorsOf(UpdateStudentDto, { dob: future })).toContain(
      'dob cannot be in the future',
    );
  });
});
