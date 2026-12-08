import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateThreadDto, SendMessageDto } from './thread-input.dto';

const STUDENT = '01a250db-478d-7000-8000-000000000001';
const invalidFields = (cls: new () => object, body: object) =>
  validateSync(plainToInstance(cls, body)).map((e) => e.property);

describe('message input trimming', () => {
  it('rejects a whitespace-only reply', () => {
    expect(invalidFields(SendMessageDto, { body: '   ' })).toEqual(['body']);
  });

  it('rejects a whitespace-only subject', () => {
    expect(
      invalidFields(CreateThreadDto, {
        studentId: STUDENT,
        subject: '   ',
        body: 'Hello',
      }),
    ).toEqual(['subject']);
  });

  it('trims real text', () => {
    const dto = plainToInstance(SendMessageDto, { body: '  Thanks!  ' });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.body).toBe('Thanks!');
  });
});
