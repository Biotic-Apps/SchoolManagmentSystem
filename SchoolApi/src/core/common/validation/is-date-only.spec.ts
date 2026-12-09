import { validate } from 'class-validator';
import { IsDateOnly, isDateOnly } from './is-date-only';

class Dto {
  @IsDateOnly()
  on!: string;
}

const errorsFor = async (on: string) => {
  const dto = new Dto();
  dto.on = on;
  return validate(dto);
};

describe('isDateOnly (audit F-13)', () => {
  it('accepts real calendar dates', () => {
    expect(isDateOnly('2026-02-28')).toBe(true);
    expect(isDateOnly('2028-02-29')).toBe(true);
    expect(isDateOnly('2026-12-31')).toBe(true);
  });

  it('rejects impossible dates instead of rolling them over', () => {
    expect(isDateOnly('2026-02-31')).toBe(false);
    expect(isDateOnly('2026-02-29')).toBe(false);
    expect(isDateOnly('2026-04-31')).toBe(false);
    expect(isDateOnly('2026-13-01')).toBe(false);
    expect(isDateOnly('26-01-01')).toBe(false);
    expect(isDateOnly(20260101)).toBe(false);
  });

  it('is what the decorator validates', async () => {
    expect(await errorsFor('2026-02-28')).toHaveLength(0);
    const errors = await errorsFor('2026-02-30');
    expect(errors).toHaveLength(1);
    expect(Object.values(errors[0].constraints ?? {})[0]).toContain(
      'valid date',
    );
  });
});
