-- Record the moment and Terms version a teacher agreed to at signup.
-- Nullable so existing accounts, and students, stay unchanged.
ALTER TABLE "User"
  ADD COLUMN "termsAcceptedAt" TIMESTAMPTZ(6),
  ADD COLUMN "termsVersion" TEXT;
