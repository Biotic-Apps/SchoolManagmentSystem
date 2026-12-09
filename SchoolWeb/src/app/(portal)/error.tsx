"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FallbackPanel } from "../_fallback/FallbackPanel";

/**
 * A render error in a portal page (audit W1). It sits under (portal)/layout.tsx, so the sidebar and
 * top bar stay and the user keeps their place instead of a blank "Application error" screen.
 */
export default function PortalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <FallbackPanel
      icon={TriangleAlert}
      title="Something went wrong"
      description="This page hit an unexpected problem. Try again, or open another section from the menu."
      actions={
        <>
          <Button size="sm" onClick={() => retry()}>
            Try again
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </>
      }
    />
  );
}
