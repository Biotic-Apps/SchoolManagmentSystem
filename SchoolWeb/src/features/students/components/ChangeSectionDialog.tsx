"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { SelectField } from "@/components/shared/form/SelectField";
import { TextField } from "@/components/shared/form/TextField";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { todayIso } from "@/lib/dates";
import { placementLabel } from "../options";
import type { StudentDetail } from "../types";
import { useChangeSectionForm } from "../use-change-section-form";

export function ChangeSectionDialog({ student, onClose }: { student: StudentDetail; onClose: () => void }) {
  const { form, submit, submitting, formError, options, loadingOptions } = useChangeSectionForm(student, onClose);
  const today = todayIso();

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Section and roll number of ${student.name}`}
      description={`Currently in ${placementLabel(student.className, student.sectionName)}, roll no ${student.rollNo ?? "not set"}. Moving keeps the old section in the enrollment history from the effective date. To correct only the roll number, keep the current section.`}
      submitLabel="Save"
      submitting={submitting}
      onSubmit={submit}
      form={form}
      error={formError}
    >
      <SelectField
        name="sectionId"
        label="New section"
        options={options}
        placeholder={loadingOptions ? "Loading sections" : "Select"}
        required
      />
      <TextField name="rollNo" label="Roll number" inputMode="numeric" hint="Leave blank to take the next free number." />
      <TextField name="effectiveDate" label="Effective date" type="date" max={today} required />
      <TextareaField name="reason" label="Reason" rows={3} required />
    </FormDialog>
  );
}
