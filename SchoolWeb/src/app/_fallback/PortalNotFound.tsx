"use client";

import dynamic from "next/dynamic";

/**
 * The signed-in 404 inside the portal shell. The root not-found.tsx ships with every route (marketing
 * home included), so the shell is split into its own chunk that only loads when a signed-in user
 * actually lands on a 404 (audit W1 without growing the home page's JavaScript, W2).
 */
export const PortalNotFound = dynamic(() => import("./PortalNotFoundShell"));
