-- Reliability (audit academics-ops #3): a retried "notifications.send" job must not create and
-- deliver a second copy to recipients it already reached. Each row carries "<job key>:<userId>".
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "notifications_dedupe_key_key" ON "notifications"("dedupe_key");
