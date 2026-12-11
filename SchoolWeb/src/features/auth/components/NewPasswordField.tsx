"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { TextField } from "@/components/shared/form/TextField";
import { PasswordHints } from "./PasswordHints";

interface NewPasswordFieldProps {
  name: string;
  label: string;
  required?: boolean;
  /** Extra text above the checklist, e.g. "Optional. Leave empty to generate one." */
  hint?: string;
  /** Optional fields show the checklist only once something is typed. */
  hideHintsWhenEmpty?: boolean;
  className?: string;
}

/** A new-password input with the live rule checklist (letter, number, special character, length). */
export function NewPasswordField({ name, label, required, hint, hideHintsWhenEmpty, className }: NewPasswordFieldProps) {
  const { control } = useFormContext();
  const value = (useWatch({ control, name }) as string | undefined) ?? "";

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <TextField name={name} label={label} type="password" autoComplete="new-password" required={required} hint={hint} />
      {(!hideHintsWhenEmpty || value.length > 0) && <PasswordHints value={value} />}
    </div>
  );
}
