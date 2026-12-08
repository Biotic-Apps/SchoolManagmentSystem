-- Public reference for admission applications: the application number is a
-- per-branch sequence (guessable), so families get a random reference too.
ALTER TABLE "admission_applications" ADD COLUMN "public_ref" TEXT;

-- Backfill existing rows with a random value each, in the same XXXX-XXXX-XXXX
-- shape (hex digits are valid reference characters).
UPDATE "admission_applications" AS a
SET "public_ref" = substr(r.h, 1, 4) || '-' || substr(r.h, 5, 4) || '-' || substr(r.h, 9, 4)
FROM (
  SELECT "id", upper(substr(md5(gen_random_uuid()::text || random()::text), 1, 12)) AS h
  FROM "admission_applications"
) AS r
WHERE a."id" = r."id";

CREATE UNIQUE INDEX "admission_applications_public_ref_key" ON "admission_applications"("public_ref");
