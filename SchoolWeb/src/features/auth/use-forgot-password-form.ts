import { useState } from "react";
import { useServerForm } from "@/lib/use-server-form";
import { requestPasswordReset } from "./api";
import { forgotPasswordSchema, type ForgotPasswordValues } from "./schemas";

/** The API always answers ok (no account enumeration), so the page shows one generic message. */
export function useForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const result = useServerForm<ForgotPasswordValues>({
    schema: forgotPasswordSchema,
    defaultValues: { identifier: "" },
    onSubmit: ({ identifier: value }) => {
      setIdentifier(value.trim());
      return requestPasswordReset(value);
    },
    onSuccess: () => setSent(true),
  });
  return { ...result, sent, identifier, again: () => setSent(false) };
}
