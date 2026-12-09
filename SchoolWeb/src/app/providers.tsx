"use client";

import { useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { z } from "zod";
import { Toaster } from "@/components/shared/Toaster";
import { makeQueryClient } from "@/lib/query-client";
import { SessionProvider } from "@/features/auth/session-context";
import { startEarlySession } from "@/features/auth/early-session";

// zod 4 probes `new Function` for its fast path; the CSP forbids eval, so every page logged a
// violation. Jitless mode skips the probe (QA 2026-12-09).
z.config({ jitless: true });

// Module scope, not an effect: the silent refresh and /me start while the page is still hydrating (audit W8).
startEarlySession();

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{children}</SessionProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
