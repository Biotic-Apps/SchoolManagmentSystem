import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useServerForm } from "@/lib/use-server-form";
import { resetPassword } from "./api";
import { resetPasswordSchema, type ResetPasswordValues } from "./schemas";

export function useResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [linkToken] = useState(() => params.get("token") ?? "");
  // The forgot page passes the email or phone along, so only the code is left to type.
  const [identifier] = useState(() => params.get("for") ?? "");

  // Keep the token out of the address bar, history and referrers once it has been read.
  useEffect(() => {
    if (linkToken || identifier) window.history.replaceState(null, "", "/reset-password");
  }, [linkToken, identifier]);

  const result = useServerForm<ResetPasswordValues>({
    schema: resetPasswordSchema,
    defaultValues: { token: linkToken, identifier, code: "", newPassword: "", confirmPassword: "" },
    onSubmit: ({ token, identifier: who, code, newPassword }) =>
      resetPassword(
        token ? { token: token.trim() } : { identifier: who.trim(), code: code.replace(/\s/g, "") },
        newPassword,
      ),
    onSuccess: () => router.replace("/login?reason=reset"),
  });
  return { ...result, hasLinkToken: !!linkToken };
}
