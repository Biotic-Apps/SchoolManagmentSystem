import type { Metadata } from "next";
import { requireRecordId } from "../../record-id";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { StudentDetailPage } from "@/features/students/components/StudentDetailPage";

export const metadata: Metadata = { title: "Student" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = requireRecordId((await params).id);
  return (
    <ModuleGuard moduleId="students" detail>
      <StudentDetailPage studentId={id} />
    </ModuleGuard>
  );
}
