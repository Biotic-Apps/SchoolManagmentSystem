import { formatDate, parseDate } from '../../../core/common/dates';
import { invalid, recordLocked } from '../../../core/common/errors/errors';
import { formatMinor } from '../money';

/** BranchSetting keys (value JSON) for the branch's finance rules. */
export const BOOKS_CLOSED_KEY = 'finance.booksClosedUntil';
export const MAX_ADVANCE_KEY = 'finance.maxAdvanceMinor';

/**
 * Advance credit a counter payment may create without the cashier
 * confirming it (audit F-05): Rs 20,000. Branches can change it.
 */
export const DEFAULT_MAX_ADVANCE_MINOR = 2_000_000n;

export interface FinanceRules {
  /** Last day of the closed books (inclusive), or null = nothing closed. */
  booksClosedUntil: Date | null;
  maxAdvanceMinor: bigint;
}

/** Reads the stored JSON values; anything malformed falls back to defaults. */
export function financeRules(
  rows: readonly { key: string; value: unknown }[],
): FinanceRules {
  const value = (key: string) => rows.find((r) => r.key === key)?.value;
  const closed = value(BOOKS_CLOSED_KEY);
  const advance = value(MAX_ADVANCE_KEY);
  return {
    booksClosedUntil:
      typeof closed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(closed)
        ? parseDate(closed)
        : null,
    maxAdvanceMinor:
      typeof advance === 'number' &&
      Number.isSafeInteger(advance) &&
      advance >= 0
        ? BigInt(advance)
        : DEFAULT_MAX_ADVANCE_MINOR,
  };
}

/**
 * Period lock (audit F-12): nothing dated on or before the closed date may be
 * created, edited, deleted or reversed, so a month already reported can't
 * silently change. `what` names the record for the message.
 */
export function assertBooksOpen(
  rules: Pick<FinanceRules, 'booksClosedUntil'>,
  date: Date,
  what: string,
): void {
  const closed = rules.booksClosedUntil;
  if (closed && date.getTime() <= closed.getTime()) {
    throw recordLocked(
      `Books are closed up to ${formatDate(closed)}: ${what} dated ${formatDate(date)} can't be changed. Ask the principal to reopen the period, or record a correction dated today.`,
    );
  }
}

/**
 * Which part of a finance-settings change only a principal or super admin
 * may make, or null when `fees.approve` is enough. Closing the books further
 * is routine; reopening a period (an earlier date or null) or changing the
 * advance limit loosens a control, so it is a principal-level decision.
 * Re-sending the current values changes nothing and is allowed.
 */
export function principalOnlyChange(
  before: FinanceRules,
  change: { booksClosedUntil?: string | null; maxAdvanceMinor?: number },
): string | null {
  const closed = change.booksClosedUntil;
  if (closed !== undefined && before.booksClosedUntil) {
    if (closed === null || parseDate(closed) < before.booksClosedUntil) {
      return 'Only the principal can reopen closed books';
    }
  }
  if (
    change.maxAdvanceMinor !== undefined &&
    BigInt(change.maxAdvanceMinor) !== before.maxAdvanceMinor
  ) {
    return 'Only the principal can change the advance limit';
  }
  return null;
}

/**
 * Counter payments (audit F-05): the part above the open balance becomes
 * advance credit. Above the branch limit it needs the cashier's explicit
 * confirmation, so a typo (an extra zero) can't silently become a huge
 * credit and receipt.
 */
export function assertAdvanceAllowed(
  advanceMinor: bigint,
  maxAdvanceMinor: bigint,
  confirmed: boolean,
): void {
  if (advanceMinor <= 0n || confirmed || advanceMinor <= maxAdvanceMinor)
    return;
  throw invalid(
    `${formatMinor(advanceMinor)} is more than the open balance and would be kept as advance credit (limit ${formatMinor(maxAdvanceMinor)}). Check the amount, or confirm it as advance.`,
    {
      code: 'ADVANCE_NOT_CONFIRMED',
      advanceMinor: Number(advanceMinor),
      maxAdvanceMinor: Number(maxAdvanceMinor),
    },
  );
}
