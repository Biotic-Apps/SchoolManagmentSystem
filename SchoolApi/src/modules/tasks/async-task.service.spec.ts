import { conflict } from '../../core/common/errors/errors';
import { TASK_FAILED_MESSAGE, taskErrorMessage } from './async-task.service';

describe('taskErrorMessage', () => {
  it('keeps the text of domain errors', () => {
    expect(taskErrorMessage(conflict('Invoice is not a draft'))).toBe(
      'Invoice is not a draft',
    );
  });

  it('never stores raw database or configuration errors', () => {
    const prisma = new Error(
      'Invalid `prisma.invoice.create()` invocation: violates check constraint "invoices_amounts_check"',
    );
    expect(taskErrorMessage(prisma)).toBe(TASK_FAILED_MESSAGE);
    expect(taskErrorMessage('JAZZCASH_MERCHANT_ID is not configured')).toBe(
      TASK_FAILED_MESSAGE,
    );
  });
});
