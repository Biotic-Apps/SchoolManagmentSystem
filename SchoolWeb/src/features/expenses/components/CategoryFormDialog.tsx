"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { TextField } from "@/components/shared/form/TextField";
import type { ExpenseCategory } from "../types";
import { useCategoryForm } from "../use-catalog-forms";

interface CategoryFormDialogProps {
  schoolId: string | null;
  /** Renames this category; adds a new one when absent. */
  category?: ExpenseCategory;
  onClose: () => void;
}

export function CategoryFormDialog({ schoolId, category, onClose }: CategoryFormDialogProps) {
  const form = useCategoryForm(schoolId, onClose, category);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={category ? `Edit ${category.name}` : "Add expense category"}
      description="Available to every branch of this school."
      submitLabel={category ? "Save" : "Add category"}
      submitting={form.submitting}
      onSubmit={form.submit}
      form={form.form}
      error={form.formError}
    >
      <TextField name="name" label="Name" required maxLength={80} placeholder="e.g. Security services" />
      {category ? (
        <TextField name="code" label="Code" hint="The code cannot be changed." disabled />
      ) : (
        <TextField name="code" label="Code" hint="Optional short code, e.g. SECURITY" maxLength={30} />
      )}
    </FormDialog>
  );
}
