-- Expense payments can be voided (audit F-04): the row stays with who/why/when,
-- the bill's paid amount drops, and P&L takes it out in the month of the void.
ALTER TABLE "expense_payments"
  ADD COLUMN IF NOT EXISTS "voided_at" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "voided_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "void_reason" TEXT;
