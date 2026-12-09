-- Reliability (audit W13): the public admission form sends a per-form clientRequestId, so a fast
-- double submit or a retry after a timeout returns the first application instead of creating two.
ALTER TABLE "admission_applications" ADD COLUMN IF NOT EXISTS "client_request_id" UUID;
CREATE UNIQUE INDEX IF NOT EXISTS "admission_applications_school_id_client_request_id_key" ON "admission_applications"("school_id", "client_request_id");
