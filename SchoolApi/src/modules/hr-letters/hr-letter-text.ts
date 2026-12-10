import { formatMinor } from '../finance-core/money';
import {
  parseComponents,
  structureFor,
} from '../payroll/structures/current-structure';

/** Placeholders a template may use, with the help text shown to the office. */
export const HR_LETTER_PLACEHOLDERS = {
  staffName: 'Staff member name',
  designation: 'Designation, e.g. Teacher',
  employeeNo: 'Employee number',
  joiningDate: 'Joining date, e.g. 01-Apr-2026',
  salary: 'Current monthly gross salary, e.g. Rs 50,000.00',
  schoolName: 'School name',
  branchName: 'Branch name',
  today: 'Issue date',
  effectiveDate: 'Effective date chosen when generating',
} as const;

export type HrLetterPlaceholder = keyof typeof HR_LETTER_PLACEHOLDERS;
export type HrLetterValues = Record<HrLetterPlaceholder, string>;

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;

const isKnown = (key: string): key is HrLetterPlaceholder =>
  Object.prototype.hasOwnProperty.call(HR_LETTER_PLACEHOLDERS, key);

/** Distinct `{{names}}` in the body that the letter cannot fill. */
export function unknownPlaceholders(body: string): string[] {
  const unknown = new Set<string>();
  for (const match of body.matchAll(PLACEHOLDER)) {
    if (!isKnown(match[1])) unknown.add(match[1]);
  }
  return [...unknown];
}

/** Fills known placeholders; unknown ones print as nothing (never as `{{foo}}`). */
export function fillPlaceholders(body: string, values: HrLetterValues): string {
  return body.replace(PLACEHOLDER, (_match, key: string) =>
    isKnown(key) ? values[key] : '',
  );
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** DATE column or `YYYY-MM-DD` → "01-Apr-2026", the app's display format. */
export function letterDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date =
    typeof value === 'string'
      ? new Date(`${value.slice(0, 10)}T00:00:00Z`)
      : value;
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${day}-${MONTHS[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
}

export interface SalaryRow {
  effectiveFrom: string;
  createdAt: Date;
  basicMinor: bigint;
  allowances: unknown;
}

/**
 * Gross monthly salary (basic + allowances) of the structure in force for
 * `month` (`YYYY-MM`), as "Rs 50,000.00". Empty when no salary is set up.
 */
export function salaryText(rows: SalaryRow[], month: string): string {
  const current = structureFor(rows, month);
  if (!current) return '';
  const allowances = parseComponents(current.allowances).reduce(
    (sum, item) => sum + BigInt(item.amountMinor),
    0n,
  );
  return formatMinor(current.basicMinor + allowances, 'Rs');
}
