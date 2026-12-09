-- Security (audit C2): the SMS relay outbox holds sign-in and password-reset codes, so reading and
-- acknowledging it needs its own permission instead of settings.view. No system role gets it; only
-- Super Admin can put it in a custom role for the school's relay phone account.
-- Mirrors src/core/rbac/permission-catalogue.ts / permission-description.ts. Idempotent.
INSERT INTO "permissions" ("key", "module", "action", "description", "created_at")
VALUES ('sms.relay', 'sms', 'relay', 'SMS relay phone: read and send queued SMS (sign-in and reset codes)', now())
ON CONFLICT ("key") DO NOTHING;
