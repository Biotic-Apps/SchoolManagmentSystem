import { useEffect } from "react";
import { setActiveRoleHeader, setAuthHandlers } from "@/lib/request-context";
import { loadActiveRole } from "./active-role-store";
import { hasSessionHint } from "./auth-client";
import { takeEarlySession } from "./early-session";
import { isTransientAuthError, retryDelayMs, sleep } from "./refresh-policy";
import { renewAccessToken } from "./token-session";
import type { Session, SignOutReason, WebTokens } from "./types";

interface BootstrapOptions {
  /** `me`: GET /me already in flight (early-session.ts); the session loads it again when absent. */
  startSession: (tokens: WebTokens, me?: Promise<Session | null>) => Promise<void>;
  endLocal: (reason: SignOutReason | null) => void;
  requirePasswordChange: () => void;
}

/** Runs task until it settles with a non-transient outcome; undefined when cancelled meanwhile. */
async function untilSettled<T>(task: () => Promise<T>, isCancelled: () => boolean): Promise<T | undefined> {
  for (let attempt = 0; !isCancelled(); attempt++) {
    try {
      return await task();
    } catch (error) {
      if (!isTransientAuthError(error)) throw error;
      await sleep(retryDelayMs(attempt + 2));
    }
  }
  return undefined;
}

/** First call answers with `first` (when given), later calls (retries) run `rest`. */
function firstThen<T>(first: Promise<T> | undefined, rest: () => Promise<T>): () => Promise<T> {
  let pending = first;
  return () => {
    const next = pending ?? rest();
    pending = undefined;
    return next;
  };
}

/**
 * Silent refresh on app load, and the http client's 401 / password-change hooks.
 * Only a rejected refresh token signs out; a rate limit, network failure or 5xx keeps the
 * session in "loading" and retries with backoff.
 */
export function useAuthBootstrap({ startSession, endLocal, requirePasswordChange }: BootstrapOptions) {
  useEffect(() => {
    setAuthHandlers({
      // Throws on transient failures, so the request fails without ending the session.
      refresh: async () => (await renewAccessToken())?.accessToken ?? null,
      onExpired: () => endLocal("expired"),
      onPasswordChangeRequired: requirePasswordChange,
    });

    let cancelled = false;
    const isCancelled = () => cancelled;
    const run = async () => {
      // Refresh and /me may already be running since the bundle loaded (audit W8).
      const early = takeEarlySession();
      setActiveRoleHeader(loadActiveRole());
      if (!hasSessionHint()) return endLocal(null);
      const tokens = await untilSettled(firstThen(early?.tokens, renewAccessToken), isCancelled).catch(() => null);
      if (cancelled) return;
      if (!tokens) return endLocal(null);
      // Only the first attempt reuses the early /me; a retry after a transient failure asks again.
      let earlyMe = early?.me;
      const start = () => {
        const me = earlyMe;
        earlyMe = undefined;
        return startSession(tokens, me);
      };
      await untilSettled(start, isCancelled).catch(() => {
        if (!cancelled) endLocal("expired");
      });
    };
    void run();

    return () => {
      cancelled = true;
      setAuthHandlers(null);
    };
  }, [startSession, endLocal, requirePasswordChange]);
}
