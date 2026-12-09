import { setActiveRoleHeader } from "@/lib/request-context";
import { loadActiveRole } from "./active-role-store";
import { hasSessionHint } from "./auth-client";
import { fetchMe } from "./me-api";
import { renewAccessToken } from "./token-session";
import type { Session, WebTokens } from "./types";

export interface EarlySession {
  tokens: Promise<WebTokens | null>;
  /** Null when there is no session to load (signed out, or a forced password change comes first). */
  me: Promise<Session | null>;
}

let early: EarlySession | null = null;
let started = false;

/**
 * Starts the silent refresh and GET /me as soon as the app bundle is evaluated, instead of after React
 * has hydrated the page. On a hard load of a portal route those two calls used to wait for hydration
 * and then run back to back (audit W8); now they overlap with hydration. Runs once per page load;
 * useAuthBootstrap picks the result up with takeEarlySession(), and on any failure simply retries
 * the normal way.
 */
export function startEarlySession() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (!hasSessionHint()) return;
  setActiveRoleHeader(loadActiveRole());
  const tokens = renewAccessToken();
  const me = tokens.then((result) => (result && !result.mustChangePassword ? fetchMe() : null));
  // Consumers handle failures; this stops an unhandled-rejection report if nobody does.
  tokens.catch(() => undefined);
  me.catch(() => undefined);
  early = { tokens, me };
}

/** The early refresh + /me, once; null when it never started or was already taken. */
export function takeEarlySession(): EarlySession | null {
  const value = early;
  early = null;
  return value;
}
