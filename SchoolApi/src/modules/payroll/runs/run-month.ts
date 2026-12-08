import { formatDate } from '../../../core/common/dates';
import { conflict } from '../../../core/common/errors/errors';
import { schoolDate } from '../../../core/common/school-time';
import { periodEnd } from '../../finance-core/period';
import { payslipMonth } from '../payslips/payslip-pdf';

/**
 * Month rules of a payroll run (school clock):
 * - a run can be created and calculated (as a preview) up to the current month,
 *   never for a future month;
 * - it can be sent for approval, approved and closed only from the month's last
 *   day, so absences late in the month are still deducted.
 */
export function assertRunMonthStarted(month: string, today = schoolDate()) {
  if (month > today.slice(0, 7)) {
    throw conflict(
      `Payroll for ${payslipMonth(month)} cannot be created before the month starts`,
      { code: 'MONTH_NOT_STARTED', month },
    );
  }
}

/** First school date on which the month's run may be approved or closed. */
export const runFinalFrom = (month: string): string =>
  formatDate(periodEnd(month));

export function assertRunMonthEnded(
  month: string,
  action: string,
  today = schoolDate(),
) {
  const from = runFinalFrom(month);
  if (today < from) {
    throw conflict(
      `Payroll for ${payslipMonth(month)} can be ${action} from ${Number(from.slice(8))} ${payslipMonth(month)}, the last day of the month, so the whole month's attendance is included`,
      { code: 'MONTH_NOT_ENDED', month, allowedFrom: from },
    );
  }
}
