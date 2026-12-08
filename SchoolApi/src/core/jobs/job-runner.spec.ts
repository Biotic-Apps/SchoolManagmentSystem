import { AppError } from '../common/errors/app-error';
import { ErrorCode } from '../common/errors/error-code.enum';
import { jobRunErrorText } from './job-runner';

describe('jobRunErrorText', () => {
  it('keeps a domain error message', () => {
    expect(
      jobRunErrorText(
        new AppError(ErrorCode.CONFLICT, 'No fee plan for Grade 1'),
      ),
    ).toBe('No fee plan for Grade 1');
  });

  it('hides raw database errors behind a generic text', () => {
    class PrismaClientUnknownRequestError extends Error {
      override name = 'PrismaClientUnknownRequestError';
    }
    const text = jobRunErrorText(
      new PrismaClientUnknownRequestError(
        'Invalid `prisma.invoice.create()` invocation: violates check constraint',
      ),
    );
    expect(text).not.toContain('prisma.invoice');
    expect(text).toContain('PrismaClientUnknownRequestError');
  });
});
