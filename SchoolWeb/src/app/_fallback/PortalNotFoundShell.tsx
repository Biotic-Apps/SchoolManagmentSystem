"use client";

import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { PortalShell } from "@/components/layout/PortalShell";
import { Button } from "@/components/ui/Button";
import { SessionGate } from "@/features/auth/components/SessionGate";
import { FallbackPanel } from "./FallbackPanel";

export default function PortalNotFoundShell() {
  return (
    <SessionGate>
      <PortalShell>
        <FallbackPanel
          icon={FileQuestion}
          title="Page not found"
          description="This page doesn't exist, the link is incomplete, or the record was removed. Pick a section from the menu or go back to your dashboard."
          actions={
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          }
        />
      </PortalShell>
    </SessionGate>
  );
}
