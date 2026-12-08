-- C12: every staff role reads the notices addressed to it. HELPER and ACCOUNTANT never held
-- notices.view (principal, coordinator, head teacher and teacher already do). Writing and
-- publishing stay unchanged. Mirrors src/core/rbac/default-role-permissions.ts.
-- Idempotent; only adds, never removes.

INSERT INTO "role_permissions" ("role_id", "permission_key", "created_at")
SELECT r."id", g.key, now()
FROM "roles" r
JOIN (
  VALUES
    ('HELPER', 'notices.view'),
    ('ACCOUNTANT', 'notices.view')
) AS g(role_key, key) ON g.role_key = r."key"
WHERE r."is_system" = true
  AND EXISTS (SELECT 1 FROM "permissions" p WHERE p."key" = g.key)
ON CONFLICT DO NOTHING;
