-- Password reset by a 6-digit code (typed with the email or phone), next to the link token.
ALTER TABLE "password_reset_tokens"
  ADD COLUMN "code_hash" TEXT,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
