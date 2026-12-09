/**
 * Readable text for Settings › Support › Background jobs (audit W9).
 *
 * Job names are code identifiers ("fees.generateInvoices") and the queue a job
 * runs on is an infrastructure detail ("reports" also runs fee generation), so
 * the list showed "Fees.generateinvoices · Reports". The module prefix is the
 * category a person recognises; the rest is the action.
 */

const CATEGORY_LABELS: Record<string, string> = {
  fees: 'Fees',
  payroll: 'Payroll',
  results: 'Results',
  documents: 'Documents',
  notifications: 'Notifications',
  imports: 'Imports',
  reports: 'Reports',
  maintenance: 'Maintenance',
  approvals: 'Approvals',
  attendance: 'Attendance',
  complaints: 'Complaints',
  diary: 'Diary',
  expenses: 'Expenses',
  inventory: 'Inventory',
  meetings: 'Meetings',
  notices: 'Notices',
  promotions: 'Promotions',
  schools: 'Schools',
};

/** Actions whose word-split reads badly. Keyed by the full job name. */
const LABEL_OVERRIDES: Record<string, string> = {
  'documents.idCard': 'Student ID card',
  'documents.idCardSheet': 'Student ID card sheet',
  'documents.staffIdCard': 'Staff ID card',
  'documents.staffIdCardSheet': 'Staff ID card sheet',
  'documents.render': 'Render document',
  'complaints.slaCheck': 'Complaint SLA check',
  'maintenance.auditPartitions': 'Audit log partitions',
  'notifications.direct': 'Direct message',
  'reports.generate': 'Generate report',
  'results.compute': 'Compute results',
  'results.print': 'Print results',
  'payroll.calculate': 'Calculate payroll',
  'payroll.payslips': 'Payslips',
  'schools.delete': 'Delete school',
  'expenses.recurring': 'Recurring expenses',
};

function sentenceCase(words: string): string {
  const text = words.trim().toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "generateInvoices" / "due_reminders" -> "Generate invoices" / "Due reminders". */
function splitWords(identifier: string): string {
  return sentenceCase(
    identifier.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[._-]+/g, ' '),
  );
}

export function jobLabel(name: string): string {
  const override = LABEL_OVERRIDES[name];
  if (override) return override;
  const dot = name.indexOf('.');
  return splitWords(dot === -1 ? name : name.slice(dot + 1)) || name;
}

export function jobCategory(name: string, queue: string): string {
  const prefix = name.includes('.') ? name.slice(0, name.indexOf('.')) : '';
  return (
    CATEGORY_LABELS[prefix] ?? (prefix ? splitWords(prefix) : splitWords(queue))
  );
}

/**
 * ORM / SQL / driver text. The runner already stores only a generic sentence
 * for these (`jobRunErrorText`), but runs recorded before that, or by another
 * path, still hold the raw message — e.g. "Invalid `prisma.invoice.create()`
 * invocation: ... violates check constraint ...". That names tables and
 * constraints, so it is replaced here; the full text is in the server log.
 */
const RAW_ERROR_PATTERNS: RegExp[] = [
  /prisma/i,
  /invocation/i,
  /\bconstraint\b/i,
  /\brelation "/i,
  /\bSQLSTATE\b/i,
  /\bCode: `\w+`/,
  /\bduplicate key\b/i,
  /\bsyntax error\b/i,
  /\bECONN\w+\b/,
  /\bat \S+ \(.*:\d+:\d+\)/, // stack frame
];

export const GENERIC_JOB_ERROR =
  'The job failed because of an unexpected error. The details are in the server log.';

export function readableJobError(error: string | null): string | null {
  if (!error) return error;
  // Already the runner's own generic sentence (its class-name hint is useful).
  if (
    /^Unexpected error \(\w+\)\. The details are in the server log\.$/.test(
      error,
    )
  )
    return error;
  return RAW_ERROR_PATTERNS.some((pattern) => pattern.test(error))
    ? GENERIC_JOB_ERROR
    : error;
}
