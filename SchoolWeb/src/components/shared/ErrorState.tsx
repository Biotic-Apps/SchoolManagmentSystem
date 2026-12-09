import { CircleAlert, Lock, SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiError, hasErrorCode } from "@/lib/api-error";
import { errorMessage } from "@/lib/error-messages";
import { EmptyState } from "./EmptyState";

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

/**
 * VALIDATION_FAILED is a form-centric message ("Some fields need attention…").
 * ErrorState is only used for data-loading errors, never for form submissions,
 * so we replace it with a generic message that makes sense when no form is visible.
 */
function loadErrorMessage(error: unknown): string {
  if (hasErrorCode(error, "VALIDATION_FAILED")) {
    return "Something went wrong while loading. Please try again.";
  }
  return errorMessage(error);
}

/** Required permission keys a 403 lists (`details.required`), e.g. ["sessions.view"]. */
function requiredPermissions(error: unknown): string[] {
  if (!(error instanceof ApiError) || error.code !== "FORBIDDEN") return [];
  const details = error.details as { required?: unknown } | undefined;
  return Array.isArray(details?.required) ? details.required.filter((key): key is string => typeof key === "string") : [];
}

/** "sessions.view" -> "View sessions". */
function permissionLabel(key: string): string {
  const [module, action] = key.split(".");
  if (!action) return key;
  return `${action.charAt(0).toUpperCase()}${action.slice(1)} ${module}`;
}

/** A 403 while loading is not a failure to retry: say which permission is missing. */
function ForbiddenState({ error, className }: { error: unknown; className?: string }) {
  const required = requiredPermissions(error);
  const description = required.length
    ? `This needs the ${required.map((key) => `"${permissionLabel(key)}"`).join(" or ")} permission. Ask your administrator to add it to your role.`
    : "Your role doesn't include access to this. Ask your administrator if you need it.";
  return (
    <EmptyState
      icon={Lock}
      title="You don't have permission to view this"
      description={description}
      className={className}
    />
  );
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  if (hasErrorCode(error, "FORBIDDEN")) return <ForbiddenState error={error} className={className} />;
  // A record that does not exist (or is out of reach) won't appear on retry: no "Try again".
  if (hasErrorCode(error, "NOT_FOUND"))
    return (
      <EmptyState
        icon={SearchX}
        title="Not found"
        description={errorMessage(error)}
        className={className}
        action={
          <Button variant="secondary" size="sm" onClick={() => window.history.back()}>
            Go back
          </Button>
        }
      />
    );
  return (
    <EmptyState
      icon={CircleAlert}
      tone="error"
      title="Couldn't load this"
      description={loadErrorMessage(error)}
      className={className}
      action={
        onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}
