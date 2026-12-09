"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Branding } from "./types";

const InitialBrandingContext = createContext<Branding | null>(null);

/** Hands the server-fetched anonymous branding to the sign-in pages (no colour flash). */
export function InitialBrandingProvider({ branding, children }: { branding: Branding | null; children: ReactNode }) {
  return <InitialBrandingContext.Provider value={branding}>{children}</InitialBrandingContext.Provider>;
}

export function useInitialBranding(): Branding | null {
  return useContext(InitialBrandingContext);
}
