import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SESSION_COOKIE } from "@/lib/auth-cookie-names";
import { FallbackPanel } from "./_fallback/FallbackPanel";
import { PortalNotFound } from "./_fallback/PortalNotFound";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Every unknown URL and every notFound() (audit W1, W4, W15). Signed-in users keep the portal shell
 * (sidebar, top bar) so they carry on from the menu; everyone else gets a branded page linking home.
 */
export default async function NotFound() {
  if ((await cookies()).has(SESSION_COOKIE)) return <PortalNotFound />;

  return (
    <FallbackPanel
      standalone
      icon={FileQuestion}
      title="Page not found"
      description="This page doesn't exist, or the link is incomplete."
      actions={
        <>
          <Button asChild size="sm">
            <Link href="/">Go to the home page</Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/login">Sign in</Link>
          </Button>
        </>
      }
    />
  );
}
