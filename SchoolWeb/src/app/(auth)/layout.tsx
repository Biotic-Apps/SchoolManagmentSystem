import type { ReactNode } from "react";
import { InitialBrandingProvider } from "@/features/branding/initial-branding";
import { fetchAnonymousBranding } from "@/features/branding/server-branding";

/** Sign-in, forgot-password and reset-password: the school's branding is known on first paint. */
export default async function AuthGroupLayout({ children }: { children: ReactNode }) {
  const branding = await fetchAnonymousBranding();
  return <InitialBrandingProvider branding={branding}>{children}</InitialBrandingProvider>;
}
