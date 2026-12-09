import type { Branding } from "./types";

// Server-side only (used by the (auth) layout): the API address reachable from the web server.
const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

/**
 * The anonymous GET /branding answer (the only active school, else the default eSchool
 * branding), fetched while the sign-in page renders so it paints in the school's colour
 * instead of switching from the default purple once the browser fetch returns (live QA).
 * Not cached (the signed logo link expires); a slow or failing API falls back to the browser fetch.
 */
export async function fetchAnonymousBranding(): Promise<Branding | null> {
  if (!API_URL) return null;
  try {
    const response = await fetch(`${API_URL}/branding`, {
      headers: { Accept: "application/json" },
      // No cache: the logo link inside is signed and expires after 5 minutes.
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: Branding };
    return body.data ?? null;
  } catch {
    return null;
  }
}
