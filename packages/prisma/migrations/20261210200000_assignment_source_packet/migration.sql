SET lock_timeout = '5s';

-- Sources a student reads beside the essay (AP Lang Synthesis first). Nullable,
-- no default: every existing assignment keeps working exactly as before.
ALTER TABLE "Assignment" ADD COLUMN "sourcePacket" JSONB;
