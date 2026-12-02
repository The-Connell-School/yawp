SET lock_timeout = '5s';

-- Brian (Dec 2, 2026): the full Thesis-Driven Essay is open on the free tier
-- with no limit. Give the production type its bundle kind. Its title, modules,
-- card and grading are untouched.
UPDATE "AssignmentType" AS at
SET
  "kind" = 'thesis_driven_essay',
  "updatedAt" = NOW()
WHERE at."id" = 'clxiepcvs0004h87lutw2n5lt'
  AND at."kind" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "AssignmentType" other
    WHERE other."kind" = 'thesis_driven_essay'
      AND other."id" <> at."id"
  );

-- New free classrooms get it at provisioning; this links existing free orgs.
INSERT INTO "OrganizationAssignmentType" ("organizationId", "assignmentTypeId")
SELECT o."id", t."id"
FROM "Organization" o
CROSS JOIN "AssignmentType" t
WHERE o."plan" = 'FREE_CLASSROOM'
  AND t."kind" = 'thesis_driven_essay'
ON CONFLICT ("organizationId", "assignmentTypeId") DO NOTHING;
