import { useServerForm } from "@/lib/use-server-form";
import { useCreateHrLetterTemplate, useUpdateHrLetterTemplate } from "./api";
import { templateDefaults, templateSchema, toTemplateInput } from "./schemas";
import type { HrLetterTemplate } from "./types";

/** Create (template = null) or edit one HR letter template. The type is fixed once created. */
export function useTemplateForm(schoolId: string, template: HrLetterTemplate | null, onSaved: () => void) {
  const create = useCreateHrLetterTemplate();
  const update = useUpdateHrLetterTemplate();

  const { form, submit, submitting, formError } = useServerForm({
    schema: templateSchema,
    defaultValues: templateDefaults(template),
    onSubmit: (values) => {
      const input = toTemplateInput(values);
      return template
        ? update.mutateAsync({ id: template.id, title: input.title, bodyTemplate: input.bodyTemplate })
        : create.mutateAsync({ ...input, schoolId });
    },
    onSuccess: onSaved,
  });

  return { form, submit, submitting, formError };
}
