import { parseDate } from '../../core/common/dates';
import { monthLabel, printDate } from '../fees/challans/challan-data';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface ReportPeriod {
  /** For people: `Nov 2026`, `01-Nov-2026 to 30-Nov-2026`. */
  label: string;
  /** For file names: `2026-11`, `2026-11-01_2026-11-30`. */
  slug: string;
}

/** The month or date range a report run covers; null for "as of today" reports. */
export function reportPeriod(
  params: Record<string, unknown> | null | undefined,
): ReportPeriod | null {
  const { month, from, to } = params ?? {};
  if (typeof month === 'string' && MONTH.test(month)) {
    return { label: monthLabel(month), slug: month };
  }
  if (
    typeof from === 'string' &&
    typeof to === 'string' &&
    DATE.test(from) &&
    DATE.test(to)
  ) {
    return {
      label: `${printDate(parseDate(from))} to ${printDate(parseDate(to))}`,
      slug: `${from}_${to}`,
    };
  }
  return null;
}

/**
 * `attendance-monthly-2026-11`: the period the report covers, so November and
 * December runs no longer download under the same name. Snapshot reports
 * (aging, stock, defaulters) carry the day they were run.
 */
export function reportFileBaseName(
  key: string,
  params: Record<string, unknown>,
  today: string,
): string {
  return `${key.replace(/\./g, '-')}-${reportPeriod(params)?.slug ?? today}`;
}
