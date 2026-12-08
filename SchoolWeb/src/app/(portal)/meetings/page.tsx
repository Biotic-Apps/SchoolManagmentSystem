import { Suspense } from "react";
import type { Metadata } from "next";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { MeetingsRoute } from "@/features/meetings/components/MeetingsRoute";

export const metadata: Metadata = { title: "Meetings & Appointments" };

export default function Page() {
  return (
    <ModuleGuard moduleId="meetings">
      {/* useSearchParams (?open=) needs a Suspense boundary for static rendering. */}
      <Suspense>
        <MeetingsRoute />
      </Suspense>
    </ModuleGuard>
  );
}
