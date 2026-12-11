-- Owner decision 2026-12-11: the class teacher of a child's section may approve or reject an
-- early-leave request (common school-ERP practice), next to the office/principal. The API still
-- refuses teachers outside their SECTION (class-teacher) assignments, so subject-only teachers
-- cannot decide. pickup.approve gates nothing else. Mirrors src/core/rbac/default-role-permissions.ts.
-- Idempotent; only adds, never removes.

INSERT INTO "role_permissions" ("role_id", "permission_key", "created_at")
SELECT r."id", g.key, now()
FROM "roles" r
JOIN (
  VALUES
    ('TEACHER', 'pickup.approve')
) AS g(role_key, key) ON g.role_key = r."key"
WHERE r."is_system" = true
  AND EXISTS (SELECT 1 FROM "permissions" p WHERE p."key" = g.key)
ON CONFLICT DO NOTHING;
