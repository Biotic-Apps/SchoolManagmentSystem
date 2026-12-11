import { omit } from "@/lib/omit";
import { useServerForm } from "@/lib/use-server-form";
import { useCreateFeeHead, useUpdateFeeHead } from "./structure-api";
import { feeHeadDefaults, feeHeadSchema, toFeeHeadInput, type FeeHeadFormValues } from "./structure-schemas";
import type { FeeHead } from "./types";

/** Add a fee head, or edit one (`head`) to fix a typo. */
export function useFeeHeadForm(schoolId: string | null, head: FeeHead | null, onDone: () => void) {
  const create = useCreateFeeHead();
  const update = useUpdateFeeHead();
  return useServerForm<FeeHeadFormValues>({
    schema: feeHeadSchema,
    defaultValues: feeHeadDefaults(head),
    conflictField: "code",
    onSubmit: async (values) => {
      if (head) return update.mutateAsync({ id: head.id, input: omit(toFeeHeadInput(values, head.schoolId), ["schoolId"]) });
      if (!schoolId) throw new Error("Choose a branch first");
      return create.mutateAsync(toFeeHeadInput(values, schoolId));
    },
    onSuccess: onDone,
  });
}
