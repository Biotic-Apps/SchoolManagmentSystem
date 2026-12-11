-- Certification QA: coordinators could already run the attendance, results and payroll reports
-- through the API (each report checks its own module permission) but had no Reports page, which
-- needs reports.view. Mirrors src/core/rbac/default-role-permissions.ts.
-- Idempotent; only adds, never removes.

INSERT INTO "role_permissions" ("role_id", "permission_key", "created_at")
SELECT r."id", g.key, now()
FROM "roles" r
JOIN (
  VALUES
    ('COORDINATOR', 'reports.view'),
    ('COORDINATOR', 'reports.export')
) AS g(role_key, key) ON g.role_key = r."key"
WHERE r."is_system" = true
  AND EXISTS (SELECT 1 FROM "permissions" p WHERE p."key" = g.key)
ON CONFLICT DO NOTHING;
