import { Suspense } from "react";
import type { Metadata } from "next";
import { ApprovalsPage } from "@/features/approvals/components/ApprovalsPage";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";

export const metadata: Metadata = { title: "Approvals" };

export default function Page() {
  return (
    <ModuleGuard moduleId="approvals">
      {/* useSearchParams (?open=) needs a Suspense boundary for static rendering. */}
      <Suspense>
        <ApprovalsPage />
      </Suspense>
    </ModuleGuard>
  );
}
