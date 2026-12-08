import { ValidateBy, type ValidationOptions } from 'class-validator';
import { schoolDate } from '../school-time';

/** True for a `YYYY-MM-DD` string on or before today (school time zone). */
export function isNotFutureDate(value: unknown, now = new Date()): boolean {
  if (typeof value !== 'string') return true; // format is checked elsewhere
  return value <= schoolDate(now);
}

/** Rejects a date after today, e.g. a date of birth (`$property cannot be in the future`). */
export const NotFutureDate = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'notFutureDate',
      validator: {
        validate: (value: unknown) => isNotFutureDate(value),
        defaultMessage: () => '$property cannot be in the future',
      },
    },
    options,
  );
