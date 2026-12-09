import { useWatch } from "react-hook-form";
import { useSession } from "@/features/auth/session-context";
import type { SessionUser } from "@/features/auth/types";
import { toast } from "@/lib/toast";
import { useServerForm } from "@/lib/use-server-form";
import { updateMe } from "./api";
import { conflictToField } from "./conflict-field";
import {
  profileFormDefaults,
  profileSchema,
  sameEmail,
  samePhone,
  toProfileInput,
  type ProfileFormValues,
} from "./schemas";

export function useProfileForm() {
  const { session, updateUser } = useSession();

  const result = useServerForm<ProfileFormValues, SessionUser>({
    schema: profileSchema,
    defaultValues: profileFormDefaults(session?.user),
    onSubmit: async (values) => {
      try {
        return await updateMe(toProfileInput(values, session?.user));
      } catch (error) {
        throw conflictToField(error);
      }
    },
    onSuccess: (user) => {
      updateUser(user);
      result.form.reset(profileFormDefaults(user));
      toast.success("Your details were updated");
    },
  });

  const [email, phone] = useWatch({ control: result.form.control, name: ["email", "phone"] });
  // Changing the sign-in email/phone needs the current password; a different
  // capitalisation or phone format (0300… vs +92300…) is not a change.
  const user = session?.user;
  const contactChanged = !sameEmail(email, user?.email) || !samePhone(phone, user?.phone);
  return { ...result, dirty: result.form.formState.isDirty, contactChanged };
}
