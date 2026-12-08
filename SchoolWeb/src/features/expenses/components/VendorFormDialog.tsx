"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { TextareaField } from "@/components/shared/form/TextareaField";
import { TextField } from "@/components/shared/form/TextField";
import type { Vendor } from "../types";
import { useVendorForm } from "../use-catalog-forms";

interface VendorFormDialogProps {
  schoolId: string | null;
  /** Edits this vendor; adds a new one when absent. */
  vendor?: Vendor;
  onClose: () => void;
}

export function VendorFormDialog({ schoolId, vendor: editing, onClose }: VendorFormDialogProps) {
  const vendor = useVendorForm(schoolId, onClose, editing);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={editing ? `Edit ${editing.name}` : "Add vendor"}
      submitLabel={editing ? "Save" : "Add vendor"}
      submitting={vendor.submitting}
      onSubmit={vendor.submit}
      form={vendor.form}
      error={vendor.formError}
      size="lg"
    >
      <TextField name="name" label="Vendor name" required maxLength={150} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="contactPerson" label="Contact person" maxLength={100} />
        <TextField name="phone" label="Phone" type="tel" />
        <TextField name="email" label="Email" type="email" />
        <TextField name="ntn" label="NTN" hint="National tax number" maxLength={30} />
      </div>
      <TextareaField name="address" label="Address" rows={2} />
    </FormDialog>
  );
}
