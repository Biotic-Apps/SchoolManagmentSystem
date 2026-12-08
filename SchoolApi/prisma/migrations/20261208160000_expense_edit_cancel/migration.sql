-- Expenses: CANCELLED status (voided before any payment) with who/why/when.
ALTER TYPE "expense_status" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "expenses"
  ADD COLUMN "cancel_reason" TEXT,
  ADD COLUMN "cancelled_at" TIMESTAMPTZ(3),
  ADD COLUMN "cancelled_by_id" UUID;

-- Default expense categories (docs/api/phase4-contract.md) for schools that have none yet.
-- Mirrors src/modules/expenses/categories/default-categories.ts. Idempotent.
INSERT INTO "expense_categories" ("id", "school_id", "code", "name", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), s."id", d.code, d.name, 'ACTIVE', now(), now()
FROM "schools" s
CROSS JOIN (
  VALUES
    ('RENT', 'Rent'), ('UTILITIES', 'Utilities'), ('SUPPLIES', 'Supplies'), ('REPAIRS', 'Repairs'),
    ('MAINTENANCE', 'Maintenance'), ('TRANSPORT', 'Transport'), ('SALARY_OTHER', 'Other salaries'),
    ('OTHER', 'Other')
) AS d(code, name)
WHERE NOT EXISTS (SELECT 1 FROM "expense_categories" c WHERE c."school_id" = s."id")
ON CONFLICT DO NOTHING;

-- Edit/delete for expenses, vendors and categories: the accountant (who prepares expenses) gets
-- expenses.delete. Mirrors src/core/rbac/default-role-permissions.ts. Only adds, never removes.
INSERT INTO "role_permissions" ("role_id", "permission_key", "created_at")
SELECT r."id", g.key, now()
FROM "roles" r
JOIN (VALUES ('ACCOUNTANT', 'expenses.delete')) AS g(role_key, key) ON g.role_key = r."key"
WHERE r."is_system" = true
  AND EXISTS (SELECT 1 FROM "permissions" p WHERE p."key" = g.key)
ON CONFLICT DO NOTHING;
