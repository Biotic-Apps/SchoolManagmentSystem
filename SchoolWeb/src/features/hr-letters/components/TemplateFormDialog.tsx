"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { SelectField } from "@/components/shared/form/SelectField";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { TextField } from "@/components/shared/form/TextField";
import { HR_LETTER_PLACEHOLDERS, HR_LETTER_TYPE_OPTIONS } from "../options";
import type { HrLetterTemplate } from "../types";
import { useTemplateForm } from "../use-template-form";

interface TemplateFormDialogProps {
  schoolId: string;
  /** null = new template. */
  template: HrLetterTemplate | null;
  onClose: () => void;
}

export function TemplateFormDialog({ schoolId, template, onClose }: TemplateFormDialogProps) {
  const { form, submit, submitting, formError } = useTemplateForm(schoolId, template, onClose);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={template ? "Edit letter template" : "New letter template"}
      description="The text is filled in for each staff member when a letter is generated."
      submitLabel={template ? "Save" : "Create"}
      submitting={submitting}
      onSubmit={submit}
      form={form}
      error={formError}
      size="lg"
    >
      <SelectField
        name="type"
        label="Letter type"
        options={HR_LETTER_TYPE_OPTIONS}
        required
        disabled={!!template}
        hint={template ? "The type cannot be changed after the template is created." : undefined}
      />
      <TextField name="title" label="Title" required maxLength={200} placeholder="e.g. Experience letter" />
      <TextareaField
        name="bodyTemplate"
        label="Letter text"
        required
        rows={10}
        placeholder={"This is to certify that {{staffName}} has worked as {{designation}} at {{schoolName}} since {{joiningDate}}."}
      />
      <div className="flex flex-col gap-1.5 rounded-card border border-border bg-surface-muted p-3 text-caption text-fg-muted">
        <p className="font-medium text-fg">Placeholders you can use</p>
        <p>Leave a blank line between paragraphs.</p>
        <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {HR_LETTER_PLACEHOLDERS.map((p) => (
            <li key={p.key} className="min-w-0 break-words">
              <code className="font-mono text-fg">{`{{${p.key}}}`}</code> {p.help}
            </li>
          ))}
        </ul>
      </div>
    </FormDialog>
  );
}
