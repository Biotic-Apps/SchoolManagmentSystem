-- Live QA: QR scans refused by the attendance rules (403 no access, 423 register locked, holiday...)
-- left no trace. They are now logged as REFUSED with the reason. Additive and safe on existing rows.
ALTER TYPE "qr_scan_result" ADD VALUE IF NOT EXISTS 'REFUSED';
ALTER TABLE "qr_scan_logs" ADD COLUMN IF NOT EXISTS "reason" VARCHAR(200);
