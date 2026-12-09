import {
  GENERIC_JOB_ERROR,
  jobCategory,
  jobLabel,
  readableJobError,
} from './job-run-display';

describe('job run display (audit W9)', () => {
  it('turns job identifiers into readable labels', () => {
    expect(jobLabel('fees.generateInvoices')).toBe('Generate invoices');
    expect(jobLabel('fees.dueReminders')).toBe('Due reminders');
    expect(jobLabel('documents.staffIdCard')).toBe('Staff ID card');
    expect(jobLabel('standalone')).toBe('Standalone');
  });

  it('categorises by the module prefix, not the queue', () => {
    expect(jobCategory('fees.generateInvoices', 'reports')).toBe('Fees');
    expect(jobCategory('payroll.calculate', 'payroll')).toBe('Payroll');
    expect(jobCategory('custom.thing', 'reports')).toBe('Custom');
    expect(jobCategory('standalone', 'maintenance')).toBe('Maintenance');
  });

  it('hides raw Prisma / SQL text', () => {
    const raw =
      'Invalid `prisma.invoice.create()` invocation: Database error. Code: `23514`. Message: `new row for relation "invoices" violates check constraint "invoices_amounts_check"`';
    expect(readableJobError(raw)).toBe(GENERIC_JOB_ERROR);
  });

  it('keeps domain messages and the runner generic sentence', () => {
    expect(readableJobError('No fee plan for class 5')).toBe(
      'No fee plan for class 5',
    );
    const generic =
      'Unexpected error (PrismaClientKnownRequestError). The details are in the server log.';
    expect(readableJobError(generic)).toBe(generic);
    expect(readableJobError(null)).toBeNull();
  });
});
