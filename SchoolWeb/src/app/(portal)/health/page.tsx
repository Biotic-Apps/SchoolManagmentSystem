import { Suspense } from "react";
import type { Metadata } from "next";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { HealthRoute } from "@/features/health/components/HealthRoute";

export const metadata: Metadata = { title: "Health & Safety" };

export default function Page() {
  return (
    <ModuleGuard moduleId="health">
      {/* useSearchParams (?open=) needs a Suspense boundary for static rendering. */}
      <Suspense>
        <HealthRoute />
      </Suspense>
    </ModuleGuard>
  );
}
