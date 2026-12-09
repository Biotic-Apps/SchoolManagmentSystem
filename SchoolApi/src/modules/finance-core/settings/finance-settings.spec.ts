import {
  assertAdvanceAllowed,
  assertBooksOpen,
  BOOKS_CLOSED_KEY,
  DEFAULT_MAX_ADVANCE_MINOR,
  financeRules,
  MAX_ADVANCE_KEY,
} from './finance-settings';

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe('financeRules', () => {
  it('defaults to open books and the default advance limit', () => {
    expect(financeRules([])).toEqual({
      booksClosedUntil: null,
      maxAdvanceMinor: DEFAULT_MAX_ADVANCE_MINOR,
    });
  });

  it('reads stored values and ignores malformed ones', () => {
    expect(
      financeRules([
        { key: BOOKS_CLOSED_KEY, value: '2026-11-30' },
        { key: MAX_ADVANCE_KEY, value: 500_000 },
      ]),
    ).toEqual({ booksClosedUntil: d('2026-11-30'), maxAdvanceMinor: 500_000n });
    expect(
      financeRules([
        { key: BOOKS_CLOSED_KEY, value: { date: 'x' } },
        { key: MAX_ADVANCE_KEY, value: -1 },
      ]),
    ).toEqual({
      booksClosedUntil: null,
      maxAdvanceMinor: DEFAULT_MAX_ADVANCE_MINOR,
    });
  });
});

describe('assertBooksOpen (audit F-12)', () => {
  const rules = { booksClosedUntil: d('2026-11-30') };

  it('refuses records dated on or before the closed date', () => {
    expect(() => assertBooksOpen(rules, d('2026-11-30'), 'income')).toThrow(
      /Books are closed up to 2026-11-30/,
    );
    expect(() => assertBooksOpen(rules, d('2026-11-20'), 'income')).toThrow();
  });

  it('allows later dates and branches without a lock', () => {
    expect(() =>
      assertBooksOpen(rules, d('2026-12-01'), 'income'),
    ).not.toThrow();
    expect(() =>
      assertBooksOpen({ booksClosedUntil: null }, d('2020-01-01'), 'income'),
    ).not.toThrow();
  });
});

describe('assertAdvanceAllowed (audit F-05)', () => {
  it('allows no advance, small advances and confirmed ones', () => {
    expect(() => assertAdvanceAllowed(0n, 100n, false)).not.toThrow();
    expect(() => assertAdvanceAllowed(100n, 100n, false)).not.toThrow();
    expect(() => assertAdvanceAllowed(4_500_000n, 100n, true)).not.toThrow();
  });

  it('refuses an unconfirmed advance above the limit (typo with an extra zero)', () => {
    expect(() => assertAdvanceAllowed(4_500_000n, 2_000_000n, false)).toThrow(
      /advance credit/,
    );
  });
});
