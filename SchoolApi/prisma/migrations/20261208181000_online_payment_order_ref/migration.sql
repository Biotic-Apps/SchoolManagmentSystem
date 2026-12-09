-- Security (audit C3): gateway callbacks are bound to the INITIATED online payment through our
-- signed order reference; invoice and amount come from this row, never from the callback.
ALTER TABLE "online_payments" ADD COLUMN "order_ref" TEXT;
CREATE UNIQUE INDEX "online_payments_order_ref_key" ON "online_payments"("order_ref");
