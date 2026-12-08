-- The invoice amounts CHECK predates the sibling discount column
-- (20261012090000_family_fees_sibling_discount), so any invoice with a sibling
-- discount violated it. Recreate it with the discount in the total.
ALTER TABLE "invoices" DROP CONSTRAINT IF EXISTS "invoices_amounts_check";
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_amounts_check"
  CHECK ("subtotal_minor" >= 0 AND "concession_minor" >= 0 AND "late_fee_minor" >= 0
     AND "sibling_discount_minor" >= 0
     AND "total_minor" >= 0 AND "paid_minor" >= 0 AND "paid_minor" <= "total_minor"
     AND "total_minor" = "subtotal_minor" - "concession_minor" - "sibling_discount_minor" + "late_fee_minor");
