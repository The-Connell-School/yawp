-- Let a deleted teacher "Try it" document outlive its assignment.
--
-- Deleting an assignment (or taking a class off it) nulls the try-it
-- document's teacherPreviewClassAssignmentId and assignmentId (both FKs are
-- ON DELETE SET NULL), which the previous check refused, so the delete failed
-- for any teacher who had tried their own assignment. A submitted try-it
-- document cannot be removed instead: its Submission and immutable
-- SubmissionActivity rows are ON DELETE RESTRICT. The app now soft-deletes the
-- try-it documents first (deletedAt), and this check lets a soft-deleted one
-- lose its links. Live try-it documents keep the exact rule they had.
SET lock_timeout = '5s';
SET statement_timeout = '5min';

ALTER TABLE "Document" DROP CONSTRAINT "Document_artifact_ownership_check";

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
      AND "classAssignmentId" IS NULL
      AND (
        (
          "teacherPreviewClassAssignmentId" IS NOT NULL
          AND "assignmentId" IS NOT NULL
        )
        OR "deletedAt" IS NOT NULL
      )
    )
  ) NOT VALID;

ALTER TABLE "Document" VALIDATE CONSTRAINT "Document_artifact_ownership_check";
