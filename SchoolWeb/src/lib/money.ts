import { z } from "zod";

// Money travels as integer minor units (paisa); forms take rupees as text.

const MONEY_TEXT = /^\d+(\.\d{1,2})?$/;

/**
 * Largest amount a form accepts: Rs 9,999,999,999.99. Far above any school
 * figure, and well inside what the API can store exactly, so an absurd entry
 * gets a plain message here instead of the server's raw validator text.
 */
export const MAX_AMOUNT_MINOR = 999_999_999_999;

/** "1,250.50" → 125050; null when blank or invalid. */
export function toMinor(text: string | null | undefined): number | null {
  const clean = (text ?? "").replace(/,/g, "").trim();
  if (!MONEY_TEXT.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** 125050 → "1250.5" for prefilling a money input. */
export function toMoneyText(amountMinor: number | null | undefined): string {
  if (amountMinor === null || amountMinor === undefined) return "";
  return String(amountMinor / 100);
}

/** Form rule for a rupee amount typed as text. */
export const moneyText = (label: string, { required = true, allowZero = false } = {}) =>
  z
    .string()
    .trim()
    .refine((value) => !required || !!value, { message: `Enter ${label}` })
    .refine((value) => !value.startsWith("-"), { message: `${capital(label)} cannot be negative` })
    .refine((value) => !value || value.startsWith("-") || toMinor(value) !== null, {
      message: `Enter ${label} in rupees, e.g. 1500 or 1500.50`,
    })
    .refine((value) => !value || allowZero || (toMinor(value) ?? 1) > 0, { message: `${capital(label)} must be more than 0` })
    .refine((value) => (toMinor(value) ?? 0) <= MAX_AMOUNT_MINOR, {
      message: `${capital(label)} must be at most Rs 9,999,999,999.99`,
    });

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
