import { z } from "zod";
import type { SessionUser } from "@/features/auth/types";
import { blankToNull, optionalEmail, optionalPhone, requiredText } from "@/lib/validation";
import type { ProfileInput } from "./types";

export const profileSchema = z
  .object({
    name: requiredText("your name"),
    email: optionalEmail,
    phone: optionalPhone,
    // Sent only when the login email/phone changes (the API requires it then).
    currentPassword: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.email || values.phone) return;
    const message = "Enter an email or a phone number so you can sign in";
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["email"], message });
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message });
  });

export type ProfileFormValues = z.infer<typeof profileSchema>;

export function profileFormDefaults(user: SessionUser | undefined): ProfileFormValues {
  return { name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "", currentPassword: "" };
}

/** Email as the API compares it: trimmed, case-insensitive. */
const canonicalEmail = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

/** Phone digits with Pakistani 0300… and +92300… / 0092300… treated as the same number. */
function canonicalPhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.startsWith("0092")) return `0${digits.slice(4)}`;
  if (digits.startsWith("92") && digits.length === 12) return `0${digits.slice(2)}`;
  return digits;
}

export const sameEmail = (a: string | null | undefined, b: string | null | undefined) =>
  canonicalEmail(a) === canonicalEmail(b);

export const samePhone = (a: string | null | undefined, b: string | null | undefined) =>
  canonicalPhone(a) === canonicalPhone(b);

/**
 * An email/phone that only differs in capitalisation or formatting from the
 * stored one is sent back unchanged, so the API sees no sign-in change and
 * does not ask for the current password.
 */
export function toProfileInput(values: ProfileFormValues, original?: SessionUser): ProfileInput {
  const email = original && sameEmail(values.email, original.email) ? (original.email ?? null) : blankToNull(values.email);
  const phone = original && samePhone(values.phone, original.phone) ? (original.phone ?? null) : blankToNull(values.phone);
  return {
    name: values.name.trim(),
    email,
    phone,
    ...(values.currentPassword ? { currentPassword: values.currentPassword } : {}),
  };
}
