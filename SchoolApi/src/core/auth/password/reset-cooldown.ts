/**
 * Per-account limit on password-reset messages (audit S13): the per-IP auth
 * throttle alone let rotating IPs flood a parent's phone with paid reset SMS.
 * At most one message per minute and five per hour per account; extra
 * requests are silently dropped (the caller always sees success).
 */
export const RESET_COOLDOWN_MS = 60_000;
export const RESET_HOURLY_LIMIT = 5;
export const RESET_WINDOW_MS = 60 * 60_000;

/** `recent`: creation times of the account's reset tokens in the last hour. */
export function resetCooldownActive(
  recent: readonly Date[],
  now = new Date(),
): boolean {
  if (recent.length >= RESET_HOURLY_LIMIT) return true;
  return recent.some((at) => now.getTime() - at.getTime() < RESET_COOLDOWN_MS);
}
