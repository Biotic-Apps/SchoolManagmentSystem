-- Audit F-09: a purchase order can have several vendor bills (one per
-- delivery, and a new one after a bill is cancelled), so the one-bill-per-PO
-- unique index becomes a plain index.
DROP INDEX IF EXISTS "expenses_purchase_order_id_key";
CREATE INDEX IF NOT EXISTS "expenses_purchase_order_id_idx" ON "expenses"("purchase_order_id");
