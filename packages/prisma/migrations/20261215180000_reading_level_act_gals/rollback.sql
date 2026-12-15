SET lock_timeout = '5s';

-- Restore Rubric and AssignmentType columns from the forward migration snapshot.

UPDATE "Rubric" AS r
SET
  "schemaJson" = b."original",
  "updatedAt" = NOW()
FROM "_rl_act_gals_backup_20261215" AS b
WHERE b."table_name" = 'Rubric'
  AND b."row_id" = r.id
  AND b."column_name" = 'schemaJson';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = b."original",
  "updatedAt" = NOW()
FROM "_rl_act_gals_backup_20261215" AS b
WHERE b."table_name" = 'AssignmentType'
  AND b."row_id" = at.id
  AND b."column_name" = 'gradingPromptConfigJson';

DROP TABLE IF EXISTS "_rl_act_gals_backup_20261215";
