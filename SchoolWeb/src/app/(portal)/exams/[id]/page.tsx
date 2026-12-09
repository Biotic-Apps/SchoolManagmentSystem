import type { Metadata } from "next";
import { requireRecordId } from "../../record-id";
import { ModuleGuard } from "@/features/modules/components/ModuleGuard";
import { ExamDetailPage } from "@/features/exams/components/detail/ExamDetailPage";

export const metadata: Metadata = { title: "Exam" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = requireRecordId((await params).id);
  return (
    <ModuleGuard moduleId="exams" detail>
      <ExamDetailPage examId={id} />
    </ModuleGuard>
  );
}
