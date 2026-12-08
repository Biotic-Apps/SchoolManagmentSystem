import type { AuditTimelineEntry } from "@/components/shared/AuditTimeline";
import { actionKind } from "@/lib/audit/actions";
import { summariseAudit, type NameLookup } from "@/lib/audit/summary";
import type { AuditLog } from "./types";

function onBehalfName(value: AuditLog["onBehalfOf"]): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.name;
}

/** API audit log → timeline entry with a plain-language title and readable changes. */
export function toTimelineEntry(log: AuditLog, lookup: NameLookup): AuditTimelineEntry {
  const { title, changes } = summariseAudit(log.action, log.before, log.after, lookup);
  return {
    id: log.id,
    action: log.action,
    title,
    kind: actionKind(log.action),
    actorName: log.actor?.name ?? "System",
    onBehalfOfName: onBehalfName(log.onBehalfOf),
    at: log.at,
    changes,
  };
}

const NAME_FIELDS = ["name", "fullName", "title", "label", "email", "admissionNo", "employeeNo", "code"] as const;

function nameIn(snapshot: Record<string, unknown> | null): string | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  for (const field of NAME_FIELDS) {
    const value = snapshot[field];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/** "ApprovalRequest" → "Approval request". */
export function entityTypeLabel(entityType: string): string {
  const text = entityType
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : entityType;
}

/** Which record an entry is about: its type plus a display name from the snapshot, when one was recorded. */
export function auditRecordLabel(log: AuditLog): { type: string; name: string | null } {
  return { type: entityTypeLabel(log.entityType), name: nameIn(log.after) ?? nameIn(log.before) };
}
