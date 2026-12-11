import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "./api-error";
import { errorMessage } from "./error-messages";

interface Issue {
  field?: string;
  message: string;
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// class-validator style: "email must be an email" -> field "email".
function fromString(text: string): Issue {
  const [first] = text.split(" ");
  return { field: first, message: sentence(text) };
}

function fromObject(value: Record<string, unknown>): Issue[] {
  const field = (value.field ?? value.property ?? value.path) as string | undefined;
  const raw = value.message ?? value.messages ?? value.constraints;
  if (field && raw !== undefined) {
    const texts = typeof raw === "string" ? [raw] : Object.values(raw as object).map(String);
    return texts.map((message) => ({ field: String(field), message: sentence(message) }));
  }
  // Only text is a message; numbers/ids (e.g. `{ differenceMinor: -49950 }`) are data for the screen.
  return Object.entries(value).flatMap(([key, entry]) =>
    (Array.isArray(entry) ? entry : [entry])
      .filter((message): message is string => typeof message === "string")
      // Machine codes (e.g. `{ reason: "LEAVE_TOO_OLD" }`) are not messages: the
      // error's own message is shown instead.
      .filter((message) => !/^[A-Z][A-Z0-9_]+$/.test(message))
      .map((message) => ({ field: key, message: sentence(message) })),
  );
}

export function validationIssues(error: unknown): Issue[] {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_FAILED") return [];
  const { details } = error;
  if (Array.isArray(details)) {
    return details.flatMap((entry) =>
      typeof entry === "string" ? [fromString(entry)] : fromObject(entry as Record<string, unknown>),
    );
  }
  if (details && typeof details === "object") return fromObject(details as Record<string, unknown>);
  return [];
}

/** Request field a CONFLICT names in `details.field` (e.g. `guardians.1.cnic`), if any. */
export function conflictPath(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "CONFLICT") return null;
  const { details } = error;
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const field = (details as { field?: unknown }).field;
  return typeof field === "string" ? field : null;
}

/** A fixed field, or one picked from the error (null: show it as the form-level alert). */
export type ConflictField<T extends FieldValues> = Path<T> | ((error: ApiError) => Path<T> | null);

/** Puts server errors on matching fields; returns the message for the form-level alert, if any. */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  conflictField?: ConflictField<T>,
): string | null {
  if (conflictField && error instanceof ApiError && error.code === "CONFLICT") {
    const field = typeof conflictField === "function" ? conflictField(error) : conflictField;
    if (field) {
      setError(field, { type: "server", message: errorMessage(error) });
      return null;
    }
  }
  const issues = validationIssues(error);
  const unmatched = issues.filter((issue) => {
    if (!issue.field || !fields.includes(issue.field)) return true;
    setError(issue.field as Path<T>, { type: "server", message: issue.message });
    return false;
  });
  if (issues.length > 0 && unmatched.length === 0) return null;
  if (unmatched.length > 0) return unmatched.map((issue) => issue.message).join(" ");
  return errorMessage(error);
}
