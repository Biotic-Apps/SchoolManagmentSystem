import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, ValidateBy } from 'class-validator';

const DATE_ONLY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * True for a real calendar `YYYY-MM-DD`. The regex alone lets `2026-02-31`
 * through and `Date` silently rolls it into March (audit F-13), so the date
 * must also survive a UTC round trip unchanged.
 */
export function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

const DateOnly = () =>
  ValidateBy({
    name: 'isDateOnly',
    validator: {
      validate: (value: unknown) => isDateOnly(value),
      defaultMessage: () => '$property must be a valid date (YYYY-MM-DD)',
    },
  });

/** `YYYY-MM-DD` request field (a real calendar date). */
export const IsDateOnly = () =>
  applyDecorators(
    ApiProperty({ example: '2026-04-01', format: 'date' }),
    DateOnly(),
  );

export const IsOptionalDateOnly = () =>
  applyDecorators(
    ApiPropertyOptional({ example: '2026-04-01', format: 'date' }),
    IsOptional(),
    DateOnly(),
  );
