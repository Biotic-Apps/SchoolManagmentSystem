export const ROLE_KEYS = [
  "SUPER_ADMIN",
  "PRINCIPAL",
  "COORDINATOR",
  "HEAD_TEACHER",
  "TEACHER",
  "HELPER",
  "ACCOUNTANT",
  "PARENT",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  SUPER_ADMIN: "Super Admin",
  PRINCIPAL: "Principal",
  COORDINATOR: "Coordinator",
  HEAD_TEACHER: "Head Teacher",
  TEACHER: "Teacher",
  HELPER: "Helper",
  ACCOUNTANT: "Accountant",
  PARENT: "Parent",
};

export function isRoleKey(value: string): value is RoleKey {
  return (ROLE_KEYS as readonly string[]).includes(value);
}

/** Names of custom roles seen in API responses (key → name), so every label reads the real name. */
const customRoleNames = new Map<string, string>();

/** Remembers custom role names (e.g. from GET /users `roleNames`) for roleLabel(). */
export function rememberRoleNames(keys: readonly string[], names: readonly (string | undefined)[] | undefined): void {
  if (!names) return;
  keys.forEach((key, index) => {
    const name = names[index]?.trim();
    if (name && !isRoleKey(key)) customRoleNames.set(key, name);
  });
}

/**
 * Built-in role label, or a custom role's real name when known (`name`, or one remembered from the API).
 * Otherwise custom keys (CUSTOM_QA_NOTICES_VIEWER) read as "Qa notices viewer", not the raw key.
 */
export function roleLabel(role: string, name?: string | null): string {
  if (isRoleKey(role)) return ROLE_LABELS[role];
  const known = name?.trim() || customRoleNames.get(role);
  if (known) return known;
  const text = role.replace(/^CUSTOM_/, "").replace(/[_-]+/g, " ").trim().toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : role;
}
