import { useEffect, useRef, useState, type BaseSyntheticEvent } from "react";
import { useForm, type DefaultValues, type FieldValues, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";
import { focusFirstInvalid, formOf } from "./form-focus";
import { applyServerErrors, type ConflictField } from "./form-errors";

interface ServerFormOptions<T extends FieldValues, R> {
  schema: ZodType<T>;
  defaultValues: DefaultValues<T>;
  onSubmit: (values: T) => Promise<R>;
  onSuccess?: (result: R, values: T) => void;
  /** Field that receives a CONFLICT message inline (e.g. a unique code), or a pick per error. */
  conflictField?: ConflictField<T>;
}

const CHECK_FIELDS = "Some fields need attention. Check the highlighted fields.";

/** react-hook-form + zod, with API VALIDATION_FAILED/CONFLICT errors mapped onto fields. */
export function useServerForm<T extends FieldValues, R = unknown>({
  schema,
  defaultValues,
  onSubmit,
  onSuccess,
  conflictField,
}: ServerFormOptions<T, R>) {
  // zod 4 types the input as unknown; form schemas always take an object input.
  const form = useForm<T>({
    resolver: zodResolver(schema as ZodType<T, FieldValues>) as unknown as Resolver<T>,
    defaultValues,
  });
  const [formError, setFormError] = useState<string | null>(null);
  // Live QA: the "fields need attention" banner stayed after the field was fixed.
  useEffect(() => {
    const sub = form.watch(() => setFormError((current) => (current === CHECK_FIELDS ? null : current)));
    return () => sub.unsubscribe();
  }, [form]);
  // Set synchronously, so a double click or Enter pressed again before the re-render is ignored.
  const inFlight = useRef(false);

  const submit = (event?: BaseSyntheticEvent) => {
    if (inFlight.current) {
      event?.preventDefault?.();
      return Promise.resolve();
    }
    inFlight.current = true;
    const formElement = formOf(event);
    return form
      .handleSubmit(
        async (values) => {
          setFormError(null);
          try {
            const result = await onSubmit(values);
            // Success is only reported once the server has confirmed the save.
            onSuccess?.(result, values);
          } catch (error) {
            setFormError(applyServerErrors(error, form.setError, Object.keys(values), conflictField));
            focusFirstInvalid(formElement);
          }
        },
        () => {
          setFormError(CHECK_FIELDS);
          focusFirstInvalid(formElement);
        },
      )(event)
      .finally(() => {
        inFlight.current = false;
      });
  };

  return { form, submit, submitting: form.formState.isSubmitting, formError };
}
