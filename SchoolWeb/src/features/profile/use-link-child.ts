import { useState } from "react";
import { useStartChildLink, useVerifyChildLinkOtp } from "@/features/guardians/child-links-api";
import type { ChildLinkStarted } from "@/features/guardians/types";
import { ApiError, hasErrorCode } from "@/lib/api-error";
import { useServerForm } from "@/lib/use-server-form";
import { EMPTY_LINK_CHILD, linkChildSchema, otpSchema, toChildLinkStart, type LinkChildValues, type OtpValues } from "./parent-schemas";

type Step = "details" | "otp" | "sent";

const NO_MATCH = "No child matches this admission number and date of birth. Check both and try again.";

/** A 404 here means the details are wrong, not that a record vanished (the generic text). */
function explainNoMatch(error: unknown): never {
  if (error instanceof ApiError && hasErrorCode(error, "NOT_FOUND"))
    throw new ApiError(error.status, { code: "VALIDATION_FAILED", message: NO_MATCH });
  throw error;
}

/** PARENT: admission no + DOB + relation → OTP to the child's registered phone → request for school approval. */
export function useLinkChild() {
  const [step, setStep] = useState<Step>("details");
  const [started, setStarted] = useState<ChildLinkStarted | null>(null);
  const start = useStartChildLink();
  const verify = useVerifyChildLinkOtp();

  const details = useServerForm<LinkChildValues, ChildLinkStarted>({
    schema: linkChildSchema,
    defaultValues: EMPTY_LINK_CHILD,
    onSubmit: (values) => start.mutateAsync(toChildLinkStart(values)).catch(explainNoMatch),
    onSuccess: (result) => {
      setStarted(result);
      setStep("otp");
    },
  });

  const otp = useServerForm<OtpValues>({
    schema: otpSchema,
    defaultValues: { code: "" },
    onSubmit: (values) => verify.mutateAsync({ requestId: started?.requestId ?? "", code: values.code }),
    onSuccess: () => setStep("sent"),
  });

  const restart = () => {
    details.form.reset(EMPTY_LINK_CHILD);
    otp.form.reset({ code: "" });
    setStarted(null);
    setStep("details");
  };

  return { step, started, details, otp, restart };
}
