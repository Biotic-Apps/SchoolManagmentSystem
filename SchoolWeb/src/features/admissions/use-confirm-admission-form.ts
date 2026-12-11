import { useState } from "react";
import { useWatch } from "react-hook-form";
import { useSectionOptions } from "@/features/classes/sections-api";
import { REFERENCE_METHODS } from "@/features/fees/payment-options";
import { ApiError, hasErrorCode } from "@/lib/api-error";
import { conflictPath } from "@/lib/form-errors";
import { useServerForm } from "@/lib/use-server-form";
import { useConfirmApplication } from "./api";
import { confirmFormDefaults, confirmSchema, toConfirmInput, type ConfirmFormValues } from "./schemas";
import type { Application, ConfirmedAdmission } from "./types";

const SECTION_FULL = "Section is full";

const sectionFull = () => new ApiError(409, { code: "CONFLICT", message: SECTION_FULL });

/** Confirm an offered application: fee status, section (capacity-checked) and admission date. */
export function useConfirmAdmissionForm(app: Application) {
  const confirm = useConfirmApplication();
  const sections = useSectionOptions(app.branchId, app.sessionId, app.classId);
  const [confirmed, setConfirmed] = useState<ConfirmedAdmission | null>(null);
  const [loginsSeen, setLoginsSeen] = useState(false);

  const server = useServerForm<ConfirmFormValues, ConfirmedAdmission>({
    schema: confirmSchema,
    defaultValues: confirmFormDefaults(),
    onSubmit: async (values) => {
      if (sections.isFull(values.sectionId)) throw sectionFull();
      try {
        return await confirm.mutateAsync({ id: app.id, body: toConfirmInput(values) });
      } catch (error) {
        // A 409 naming a field is about a guardian (CNIC of another guardian than the
        // phone); any other is a full section (someone took the last seat meanwhile).
        throw hasErrorCode(error, "CONFLICT") && !conflictPath(error) ? sectionFull() : error;
      }
    },
    onSuccess: setConfirmed,
    // The guardian conflict has no field on this form: it is shown as the form alert.
    conflictField: (error) => (conflictPath(error) ? null : "sectionId"),
  });

  const feeStatus = useWatch({ control: server.form.control, name: "feeStatus" });
  const feeMethod = useWatch({ control: server.form.control, name: "feeMethod" });
  const sectionOptions = sections.options.map((option) =>
    sections.isFull(option.id) ? { ...option, name: `${option.name} — full` } : option,
  );

  return {
    ...server,
    paid: feeStatus === "PAID",
    referenceRequired: REFERENCE_METHODS.has(feeMethod),
    sectionOptions,
    sectionsLoading: sections.isLoading,
    noSections: !sections.isLoading && sections.options.length === 0,
    allFull: sections.options.length > 0 && sections.options.every((option) => sections.isFull(option.id)),
    studentId: confirmed?.studentId ?? null,
    /** Parent sign-in details to show before the enrolled step. */
    pendingLogins: confirmed && !loginsSeen && confirmed.parentLogins.length > 0 ? confirmed : null,
    loginsSeen: () => setLoginsSeen(true),
  };
}
