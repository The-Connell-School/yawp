SET lock_timeout = '5s';

-- The teacher's per-assignment "play the celebration sound" toggle (Brian,
-- Dec 14, 2026). When a student submits, the Yawp! celebration always plays;
-- this only decides whether Brian's "Yaaawp!" plays with it. Defaults to on,
-- so every existing assignment gets the sound unless a teacher turns it off.
-- IF NOT EXISTS: this migration was first named
-- 20261214160000_assignment_celebration_sound, and PR preview databases
-- already applied it under that name before it was re-dated.
ALTER TABLE "Assignment" ADD COLUMN IF NOT EXISTS "celebrationSoundEnabled" BOOLEAN NOT NULL DEFAULT true;
