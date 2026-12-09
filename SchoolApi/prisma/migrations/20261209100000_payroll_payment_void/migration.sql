-- Salary payments can be voided (audit F-04): the row stays, with who/why/when,
-- and is excluded from the line's paid amount and from money totals.
ALTER TABLE "payroll_payments"
  ADD COLUMN IF NOT EXISTS "voided_at" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "voided_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "void_reason" TEXT;
