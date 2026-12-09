-- Security (audit C2): the SMS relay outbox holds sign-in and password-reset codes, so reading and
-- acknowledging it needs its own permission instead of settings.view (Principal only, see below;
-- Super Admin can also put it in a custom role for a dedicated relay phone account).
-- Mirrors src/core/rbac/permission-catalogue.ts / permission-description.ts. Idempotent.
INSERT INTO "permissions" ("key", "module", "action", "description", "created_at")
VALUES ('sms.relay', 'sms', 'relay', 'SMS relay phone: read and send queued SMS (sign-in and reset codes)', now())
ON CONFLICT ("key") DO NOTHING;

-- Keep an existing relay phone working: the system Principal role holds it (the principal's
-- phone usually runs the relay). Mirrors src/core/rbac/default-role-permissions.ts.
INSERT INTO "role_permissions" ("role_id", "permission_key", "created_at")
SELECT r."id", 'sms.relay', now()
FROM "roles" r
WHERE r."is_system" = true AND r."key" = 'PRINCIPAL'
ON CONFLICT DO NOTHING;
