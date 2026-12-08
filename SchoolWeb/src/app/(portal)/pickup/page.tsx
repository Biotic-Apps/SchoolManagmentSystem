import { Suspense } from "react";
import type { Metadata } from "next";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { PickupRoute } from "@/features/pickup/components/PickupRoute";

export const metadata: Metadata = { title: "Pickup & Departure" };

export default function Page() {
  return (
    <ModuleGuard moduleId="pickup">
      {/* useSearchParams (?open=) needs a Suspense boundary for static rendering. */}
      <Suspense>
        <PickupRoute />
      </Suspense>
    </ModuleGuard>
  );
}
