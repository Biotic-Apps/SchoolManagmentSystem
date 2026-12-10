/** "HEAD_TEACHER" → "Head teacher" (printed documents show words, not codes). */
export function designationLabel(code: string | null | undefined): string {
  if (!code) return '';
  const words = code.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
