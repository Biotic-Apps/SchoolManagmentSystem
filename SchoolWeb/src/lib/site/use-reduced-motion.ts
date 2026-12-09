"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * Hydration-safe stand-in for framer-motion's useReducedMotion on the marketing site.
 * Framer's hook reads matchMedia during the first client render, so reduced-motion visitors
 * hydrated different text than the server sent (the final step of a loop, a still ticker...) and
 * React threw error #418 and re-rendered the page (audit W14). This answers false while hydrating,
 * exactly like the server, and the real preference right after. The CSS in site.css already shows
 * the finished state under reduced motion, so nothing visible jumps.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
