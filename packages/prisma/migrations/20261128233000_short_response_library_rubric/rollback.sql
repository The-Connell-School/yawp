-- Remove the Short Response library rubric only while no assignment type grades with it.
-- Its RubricRevision history stays, like every other rubric's.
SET lock_timeout = '5s';

DELETE FROM "Rubric" AS r
WHERE r."name" = 'short-response'
  AND NOT EXISTS (SELECT 1 FROM "AssignmentType" at WHERE at."rubricId" = r."id");

RESET lock_timeout;
