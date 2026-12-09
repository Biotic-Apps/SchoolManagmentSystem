import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { hasErrorCode } from "@/lib/api-error";
import { errorMessage } from "@/lib/error-messages";
import { getAccessToken, setActiveRoleHeader } from "@/lib/request-context";
import { toast } from "@/lib/toast";
import { loadActiveChild, saveActiveChild } from "./active-child-store";
import { saveActiveRole } from "./active-role-store";
import { logoutRequest } from "./auth-client";
import { fetchMe } from "./me-api";
import { applyTokens, clearTokens } from "./token-session";
import type { AuthStatus, Session, SessionUser, SignOutReason, WebTokens } from "./types";
import { useAuthBootstrap } from "./use-auth-bootstrap";

interface SessionSnapshot {
  status: AuthStatus;
  session: Session | null;
  reason: SignOutReason | null;
}

function initialSnapshot(): SessionSnapshot {
  return { status: "loading", session: null, reason: null };
}

export function useSessionState() {
  const queryClient = useQueryClient();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [activeChildId, setActiveChildId] = useState<string | null>(null);

  const endLocal = useCallback(
    (reason: SignOutReason | null) => {
      clearTokens();
      setActiveRoleHeader(null);
      saveActiveRole(null);
      saveActiveChild(null);
      setSnapshot({ status: "anonymous", session: null, reason });
      setActiveChildId(null);
      queryClient.clear();
    },
    [queryClient],
  );

  const requirePasswordChange = useCallback(
    () => setSnapshot((current) => ({ ...current, status: "password-change" })),
    [],
  );

  const loadMe = useCallback(async (preloaded?: Promise<Session | null>) => {
    try {
      // An early /me (early-session.ts) that failed for any reason is simply asked again here.
      const me = (await preloaded?.catch(() => null)) ?? (await fetchMe());
      setActiveRoleHeader(me.activeRole);
      setSnapshot({ status: me.user.mustChangePassword ? "password-change" : "authenticated", session: me, reason: null });
      // Keep the current pick, else the one saved before a reload, else the first child.
      setActiveChildId((current) => {
        const known = (id: string | null) => !!id && me.children.some((child) => child.id === id);
        const saved = loadActiveChild();
        return known(current) ? current : known(saved) ? saved : (me.children[0]?.id ?? null);
      });
    } catch (error) {
      if (!hasErrorCode(error, "PASSWORD_CHANGE_REQUIRED")) throw error;
      requirePasswordChange();
    }
  }, [requirePasswordChange]);

  const signIn = useCallback(
    async (tokens: WebTokens, preloadedMe?: Promise<Session | null>) => {
      applyTokens(tokens);
      if (tokens.mustChangePassword) return requirePasswordChange();
      await loadMe(preloadedMe);
    },
    [loadMe, requirePasswordChange],
  );

  useAuthBootstrap({ startSession: signIn, endLocal, requirePasswordChange });

  const signOut = useCallback(
    async (reason: SignOutReason = "signed-out") => {
      await logoutRequest(getAccessToken());
      endLocal(reason);
    },
    [endLocal],
  );

  const switchRole = useCallback(
    async (role: string) => {
      const current = snapshot.session;
      if (!current || role === current.activeRole || !current.roles.includes(role)) return;
      setActiveRoleHeader(role);
      saveActiveRole(role);
      queryClient.removeQueries();
      await loadMe().catch((error) => toast.error(errorMessage(error)));
    },
    [snapshot.session, queryClient, loadMe],
  );

  const completePasswordChange = useCallback(
    () => loadMe().catch(() => endLocal("expired")),
    [loadMe, endLocal],
  );

  const selectChild = useCallback((childId: string | null) => {
    saveActiveChild(childId);
    setActiveChildId(childId);
  }, []);

  const updateUser = useCallback(
    (user: Partial<SessionUser>) =>
      setSnapshot((s) => (s.session ? { ...s, session: { ...s.session, user: { ...s.session.user, ...user } } } : s)),
    [],
  );

  return {
    status: snapshot.status,
    session: snapshot.session,
    reason: snapshot.reason,
    activeChildId,
    selectChild,
    signIn,
    signOut,
    switchRole,
    completePasswordChange,
    updateUser,
  };
}

export type SessionState = ReturnType<typeof useSessionState>;
