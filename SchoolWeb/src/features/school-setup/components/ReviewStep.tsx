"use client";

import { useFormContext } from "react-hook-form";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { academicRows, bellRows, branchRows, classRows, creationSentence, principalRows, schoolRows } from "../summary";
import type { SetupFormValues } from "../schemas";
import { ReviewSection } from "./ReviewSection";

export function ReviewStep({ onEdit }: { onEdit: (step: number) => void }) {
  const values = useFormContext<SetupFormValues>().getValues();
  return (
    <div className="flex flex-col gap-4">
      <InlineNotice tone="info">
        <span className="font-semibold">This will create: </span>
        {creationSentence(values)}.
      </InlineNotice>
      <ReviewSection title="School" rows={schoolRows(values)} onEdit={() => onEdit(0)} />
      <ReviewSection title="Main branch" rows={branchRows(values)} onEdit={() => onEdit(1)} />
      <ReviewSection title="Principal" rows={principalRows(values)} onEdit={() => onEdit(2)} />
      <ReviewSection title="Academic year" rows={academicRows(values)} onEdit={() => onEdit(2)} />
      {values.academics.createSession && (
        <>
          <ReviewSection title="Classes & subjects" rows={classRows(values)} onEdit={() => onEdit(3)} />
          <ReviewSection title="Bell schedule" rows={bellRows(values)} onEdit={() => onEdit(4)} />
        </>
      )}
    </div>
  );
}
