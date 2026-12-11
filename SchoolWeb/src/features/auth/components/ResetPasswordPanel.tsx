"use client";

import { FormProvider } from "react-hook-form";
import { FormAlert } from "@/components/shared/FormAlert";
import { TextField } from "@/components/shared/form/TextField";
import { Button } from "@/components/ui/Button";
import { useResetPasswordForm } from "../use-reset-password-form";
import { AuthFooterLink } from "./AuthFooterLink";
import { AuthLayout } from "./AuthLayout";
import { NewPasswordField } from "./NewPasswordField";

export function ResetPasswordPanel() {
  const { form, submit, submitting, formError, hasLinkToken } = useResetPasswordForm();

  return (
    <AuthLayout
      title="Choose a new password"
      description={
        hasLinkToken
          ? "Setting a new password signs you out on every device."
          : "Enter the 6-digit code we sent you. Setting a new password signs you out on every device."
      }
      footer={<AuthFooterLink href="/login">Back to sign in</AuthFooterLink>}
    >
      <FormProvider {...form}>
        <form method="post" onSubmit={submit} noValidate className="flex flex-col gap-5">
          <FormAlert message={formError} />
          {!hasLinkToken && (
            <>
              <TextField name="identifier" label="Email or phone" autoComplete="username" required />
              <TextField
                name="code"
                label="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                required
              />
            </>
          )}
          <NewPasswordField name="newPassword" label="New password" required />
          <TextField name="confirmPassword" label="Repeat new password" type="password" autoComplete="new-password" required />
          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Set new password
          </Button>
        </form>
      </FormProvider>
    </AuthLayout>
  );
}
