"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormDialog } from "@/components/shared/FormDialog";
import { SelectField } from "@/components/shared/form/SelectField";
import { TextField } from "@/components/shared/form/TextField";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { AttachmentsField } from "@/features/files/components/AttachmentsField";
import { useSectionScope } from "@/features/classes/use-section-scope";
import { useCreateHomework, useHomeworkSubjects } from "../api";
import { errorMessage } from "@/lib/error-messages";
import { isoDate, requiredText } from "@/lib/validation";

interface AssignHomeworkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sectionId: string;
}

const homeworkSchema = z.object({
  subjectId: z.string().min(1, "Choose a subject"),
  title: requiredText("Title", 500),
  description: requiredText("Description", 4000),
  dueDate: isoDate,
  maxMarks: z.string().refine((value) => !value || (Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 1000), {
    message: "Enter a whole number from 0 to 1000",
  }),
  attachmentFileIds: z.array(z.string()),
});

type FormValues = z.infer<typeof homeworkSchema>;

export function AssignHomeworkDialog({ open, onOpenChange, sectionId }: AssignHomeworkDialogProps) {
  const scope = useSectionScope();
  const section = scope.sections.find((s) => s.id === sectionId);
  // Only subjects the user may set homework for (a teacher: the ones they teach here).
  const subjects = useHomeworkSubjects(section?.id, open);
  const create = useCreateHomework();

  const form = useForm<FormValues>({
    resolver: zodResolver(homeworkSchema),
    defaultValues: {
      subjectId: "",
      title: "",
      description: "",
      dueDate: "",
      maxMarks: "",
      attachmentFileIds: [],
    },
  });

  const formError = create.error ? errorMessage(create.error) : null;

  const submit = form.handleSubmit(async (values) => {
    await create.mutateAsync({
      sectionId,
      subjectId: values.subjectId,
      title: values.title,
      description: values.description,
      dueDate: values.dueDate,
      maxMarks: values.maxMarks ? Number(values.maxMarks) : undefined,
      attachmentFileIds: values.attachmentFileIds,
    });
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Assign homework"
      description="Create a new homework assignment for this section."
      submitLabel="Assign"
      submitting={create.isPending}
      onSubmit={submit}
      form={form}
      error={formError}
      size="lg"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="subjectId"
          label="Subject"
          options={subjects.data ?? []}
          required
          className="sm:col-span-2"
        />
        <TextField name="title" label="Title" required className="sm:col-span-2" />
        <TextareaField name="description" label="Description" rows={4} required className="sm:col-span-2" />
        <TextField name="dueDate" label="Due date" type="date" required />
        <TextField name="maxMarks" label="Max marks (optional)" type="number" />
      </div>
      <AttachmentsField name="attachmentFileIds" />
    </FormDialog>
  );
}
