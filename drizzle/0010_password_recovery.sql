ALTER TABLE "users"
  ADD COLUMN "recovery_code_hash" text,
  ADD COLUMN "reset_token_hash" text,
  ADD COLUMN "reset_expires_at" timestamptz,
  ADD COLUMN "recovery_attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN "recovery_window" timestamptz;
