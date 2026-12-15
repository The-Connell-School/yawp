-- Restores the 20261111161000 rule. Try-it documents already detached by an
-- assignment delete cannot be re-linked, so the constraint is only validated
-- when none exist; otherwise it stays NOT VALID (new writes are still checked).
SET lock_timeout = '5s';
SET statement_timeout = '5min';

ALTER TABLE "Document" DROP CONSTRAINT IF EXISTS "Document_artifact_ownership_check";

ALTER TABLE "Document"
  ADD CONSTRAINT "Document_artifact_ownership_check"
  CHECK (
    ("artifactKind" = 'student' AND "membershipId" IS NOT NULL)
    OR
    (
      "artifactKind" = 'assignment-group'
      AND "membershipId" IS NULL
      AND "assignmentId" IS NOT NULL
      AND "classAssignmentId" IS NOT NULL
    )
    OR
    (
      "artifactKind" = 'teacher-assignment-preview'
      AND "membershipId" IS NOT NULL
      AND "teacherPreviewClassAssignmentId" IS NOT NULL
      AND "assignmentId" IS NOT NULL
      AND "classAssignmentId" IS NULL
    )
  ) NOT VALID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Document"
    WHERE "artifactKind" = 'teacher-assignment-preview'
      AND ("teacherPreviewClassAssignmentId" IS NULL OR "assignmentId" IS NULL)
  ) THEN
    ALTER TABLE "Document" VALIDATE CONSTRAINT "Document_artifact_ownership_check";
  END IF;
END $$;
