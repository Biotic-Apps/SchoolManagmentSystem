import type { Metadata } from "next";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { SessionsPage } from "@/features/sessions/components/SessionsPage";

export const metadata: Metadata = { title: "Sessions & Calendar" };

export default function Page() {
  return (
    // Opens for every sessions.view holder: roles without a "Sessions & Calendar" menu entry
    // (the principal's is the Branch & Calendar tab) may still follow a link here.
    <ModuleGuard moduleId="sessions" detail>
      <SessionsPage />
    </ModuleGuard>
  );
}
