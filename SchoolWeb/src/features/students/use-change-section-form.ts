import { useSectionOptions } from "@/features/classes/sections-api";
import { useServerForm } from "@/lib/use-server-form";
import { changeSectionDefaults, changeSectionSchema, toChangeSectionInput, type ChangeSectionValues } from "./action-schemas";
import { useChangeSection } from "./api";
import type { StudentDetail } from "./types";

/**
 * Moves the student to another section of the same branch session (the old
 * placement stays in the enrollment history), or gives a new roll number in
 * the current section.
 */
export function useChangeSectionForm(student: StudentDetail, onDone: () => void) {
  const change = useChangeSection(student.id);
  const enrollment = student.enrollment;
  const currentId = enrollment?.sectionId ?? null;
  const sections = useSectionOptions(enrollment?.branchId ?? null, enrollment?.sessionId ?? null);
  const server = useServerForm<ChangeSectionValues>({
    schema: changeSectionSchema(currentId),
    defaultValues: changeSectionDefaults(),
    onSubmit: (values) => change.mutateAsync(toChangeSectionInput(values)),
    onSuccess: onDone,
  });
  const options = sections.options.map((option) =>
    option.id === currentId ? { ...option, name: `${option.name} (current)` } : option,
  );
  return { ...server, options, loadingOptions: sections.isLoading, isFull: sections.isFull };
}
