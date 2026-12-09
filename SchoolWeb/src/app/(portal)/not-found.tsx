import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FallbackPanel } from "../_fallback/FallbackPanel";

/**
 * notFound() inside the portal (e.g. a malformed record id, see record-id.ts). The portal layout
 * already draws the shell, so only the panel renders here; the root not-found.tsx would add a second
 * shell inside the first (QA 2026-12-09).
 */
export default function PortalSegmentNotFound() {
  return (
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
  );
}
