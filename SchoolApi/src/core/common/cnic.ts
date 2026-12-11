/**
 * CNIC / B-Form numbers (13 digits). Stored as digits only; older screens and
 * imports saved them with dashes, so lookups match every written form.
 */
export function normalizeCnic(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const compact = raw.replace(/[\s-]/g, '');
  return /^\d{13}$/.test(compact) ? compact : null;
}

/** Every form the same 13-digit number may have been stored in. */
export function cnicForms(raw: string | null | undefined): string[] {
  const digits = normalizeCnic(raw);
  if (!digits) return [];
  const [a, b, c] = [digits.slice(0, 5), digits.slice(5, 12), digits.slice(12)];
  return [digits, `${a}-${b}-${c}`, `${a}-${b}${c}`, `${a}${b}-${c}`];
}
