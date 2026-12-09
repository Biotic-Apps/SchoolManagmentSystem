"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FallbackPanel } from "./_fallback/FallbackPanel";

/** Render error on a public page (site, sign-in, admission form, verification): audit W1. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <FallbackPanel
      standalone
      icon={TriangleAlert}
      title="Something went wrong"
      description="This page couldn't be shown. Please try again in a moment."
      actions={
        <>
          <Button size="sm" onClick={() => retry()}>
            Try again
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/">Go to the home page</Link>
          </Button>
        </>
      }
    />
  );
}
