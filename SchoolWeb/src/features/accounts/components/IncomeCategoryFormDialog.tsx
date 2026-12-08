"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { TextField } from "@/components/shared/form/TextField";
import type { IncomeCategory } from "../types";
import { useIncomeCategoryForm } from "../use-category-form";

interface IncomeCategoryFormDialogProps {
  schoolId: string | null;
  /** Renames this category; adds a new one when absent. */
  category?: IncomeCategory;
  onClose: () => void;
}

export function IncomeCategoryFormDialog({ schoolId, category, onClose }: IncomeCategoryFormDialogProps) {
  const form = useIncomeCategoryForm(schoolId, onClose, category);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={category ? `Edit ${category.name}` : "Add income category"}
      description="Available to every branch of this school."
      submitLabel={category ? "Save" : "Add category"}
      submitting={form.submitting}
      onSubmit={form.submit}
      form={form.form}
      error={form.formError}
    >
      <TextField name="name" label="Name" required maxLength={80} placeholder="e.g. Donations" />
      {category ? (
        <TextField name="code" label="Code" hint="The code cannot be changed." disabled />
      ) : (
        <TextField name="code" label="Code" hint="Optional short code, e.g. DONATION" maxLength={30} />
      )}
    </FormDialog>
  );
}
