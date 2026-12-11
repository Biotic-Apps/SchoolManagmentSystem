-- Live QA (students I-6): a section change closed nothing and overwrote the enrollment, so the old
-- section and the effective date were lost. The old enrollment now ends as SECTION_CHANGED and a new
-- one starts on the effective date. Additive and safe on existing rows.
ALTER TYPE "enrollment_status" ADD VALUE IF NOT EXISTS 'SECTION_CHANGED';

-- Live QA (students I-5): "Previous school" was asked on registration and admission but discarded.
ALTER TABLE "students" ADD COLUMN IF NOT EXISTS "previous_school" VARCHAR(150);
