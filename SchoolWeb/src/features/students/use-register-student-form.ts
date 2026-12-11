import { useEffect, useState } from "react";
import type { ParentLogin } from "@/features/guardians/types";
import { useWatch, type Path } from "react-hook-form";
import { useRouter } from "next/navigation";
import { useSectionOptions } from "@/features/classes/sections-api";
import { conflictPath } from "@/lib/form-errors";
import { useServerForm } from "@/lib/use-server-form";
import { useRegisterStudent } from "./api";
import {
  registerStudentDefaults,
  registerStudentSchema,
  toRegisterStudentInput,
  type RegisterStudentValues,
} from "./schemas";
import type { StudentDetail } from "./types";

interface RegisterScope {
  branchId: string;
  sessionId: string;
  classId: string | undefined;
}

type Registered = StudentDetail & { parentLogins: ParentLogin[] };

/** `guardians.1.cnic`: a CNIC of another guardian than the phone, shown on that guardian's CNIC. */
const GUARDIAN_CNIC = /^guardians\.\d+\.cnic$/;
const guardianCnicConflict = (error: unknown) => {
  const path = conflictPath(error);
  return path && GUARDIAN_CNIC.test(path) ? (path as Path<RegisterStudentValues>) : null;
};

/**
 * Direct registration (bypassing admissions). Guardians get parent sign-ins;
 * new ones are shown once, then the new student's page opens.
 */
export function useRegisterStudentForm(scope: RegisterScope) {
  const router = useRouter();
  const register = useRegisterStudent();
  const [registered, setRegistered] = useState<Registered | null>(null);
  const open = (student: StudentDetail) => router.push(`/students/${student.id}`);
  const server = useServerForm<RegisterStudentValues, Registered>({
    schema: registerStudentSchema,
    defaultValues: registerStudentDefaults(scope.classId),
    onSubmit: (values) => register.mutateAsync(toRegisterStudentInput(values)),
    onSuccess: (student) => (student.parentLogins.length > 0 ? setRegistered(student) : open(student)),
    conflictField: guardianCnicConflict,
  });

  const { control, setValue, getValues } = server.form;
  const classId = useWatch({ control, name: "classId" });
  const sectionId = useWatch({ control, name: "sectionId" });
  const sections = useSectionOptions(scope.branchId, scope.sessionId, classId || null);

  // A section picked for another class is no longer valid.
  useEffect(() => {
    const current = getValues("sectionId");
    if (current && !sections.isLoading && !sections.options.some((option) => option.id === current)) {
      setValue("sectionId", "");
    }
  }, [classId, sections.isLoading, sections.options, getValues, setValue]);

  return {
    ...server,
    sections,
    sectionFull: !!sectionId && sections.isFull(sectionId),
    registered,
    openRegistered: () => registered && open(registered),
  };
}
