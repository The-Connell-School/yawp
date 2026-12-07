-- Teacher usage: who uses Yawp! most, and who used it and stopped.
-- Read-only. One row per teacher (per organization they teach in).
-- Contains teacher names and emails, and only counts for anything about students.
--
-- Run against production (read replica if there is one), e.g.:
--   psql "$DATABASE_URL" -f docs/gtm/teacher-usage.sql --csv -o teacher-usage.csv
--
-- Segments:
--   power user  : student writing submitted in 4+ different weeks in the last 90 days
--   active      : any student submission or new assignment in the last 30 days
--   stopped     : real past use (2+ assignments and 10+ submissions ever),
--                 but nothing in the last 45 days
--   tried only  : signed up but never reached that level of use
-- Internal and test accounts are excluded.

WITH teachers AS (
  SELECT m.id AS membership_id, u.id AS user_id, u.name, u.email,
         o.name AS organization, o.plan::text AS plan, m."createdAt" AS joined_at
  FROM "OrgMembership" m
  JOIN "User" u ON u.id = m."userId"
  JOIN "Organization" o ON o.id = m."organizationId"
  WHERE m.role = 'TEACHER'
    AND m."isActive"
    AND NOT u."isTester" AND NOT u."isAdmin" AND NOT u."isSuperAdmin"
    AND u.email IS NOT NULL
    AND u.email NOT ILIKE '%@yawp.school'
    AND u.email NOT ILIKE '%@yawp.local'
    AND u.email NOT ILIKE '%@brock.software'
),
teacher_classes AS (
  SELECT ct."B" AS membership_id, c.id AS class_id, s.name AS school
  FROM "_ClassTeachers" ct
  JOIN "Class" c ON c.id = ct."A"
  JOIN "School" s ON s.id = c."schoolId"
),
assignments AS (
  SELECT tc.membership_id, ca.id AS class_assignment_id,
         COALESCE(ca."postAt", ca."createdAt") AS posted_at
  FROM teacher_classes tc
  JOIN "ClassAssignment" ca ON ca."classId" = tc.class_id
),
submissions AS (
  SELECT a.membership_id, d.id AS document_id, s."submittedAt" AS submitted_at
  FROM assignments a
  JOIN "Document" d ON d."classAssignmentId" = a.class_assignment_id
  JOIN "Submission" s ON s."documentId" = d.id
  WHERE d."artifactKind" IN ('student', 'assignment-group')
    AND d."deletedAt" IS NULL
    AND s."archivedAt" IS NULL
    AND s."unsubmittedAt" IS NULL
),
stats AS (
  SELECT t.*,
    (SELECT count(DISTINCT class_id) FROM teacher_classes x WHERE x.membership_id = t.membership_id) AS classes,
    (SELECT string_agg(DISTINCT school, '; ') FROM teacher_classes x WHERE x.membership_id = t.membership_id) AS schools,
    (SELECT count(*) FROM assignments x WHERE x.membership_id = t.membership_id) AS assignments,
    (SELECT max(posted_at) FROM assignments x WHERE x.membership_id = t.membership_id AND posted_at <= now()) AS last_assignment_at,
    (SELECT count(DISTINCT document_id) FROM submissions x WHERE x.membership_id = t.membership_id) AS essays_submitted,
    (SELECT max(submitted_at) FROM submissions x WHERE x.membership_id = t.membership_id) AS last_submission_at,
    (SELECT count(DISTINCT date_trunc('week', submitted_at)) FROM submissions x
      WHERE x.membership_id = t.membership_id AND submitted_at > now() - interval '90 days') AS active_weeks_90d,
    (SELECT count(DISTINCT date_trunc('week', submitted_at)) FROM submissions x
      WHERE x.membership_id = t.membership_id) AS active_weeks_ever,
    (SELECT count(*) FROM "DocumentComment" dc
      WHERE dc."membershipId" = t.membership_id AND dc."archivedAt" IS NULL) AS teacher_comments,
    (SELECT count(*) FROM "Submission" s
      WHERE s."gradedByMembershipId" = t.membership_id) AS essays_graded,
    (SELECT count(*) FROM "ReporterConversation" r
      WHERE r."membershipId" = t.membership_id AND r."deletedAt" IS NULL) AS reporter_chats,
    (SELECT count(*) FROM "LessonPlanUnit" l
      WHERE l."membershipId" = t.membership_id AND l."deletedAt" IS NULL) AS lesson_plan_units,
    (SELECT max("createdAt") FROM "Session" se WHERE se."userId" = t.user_id) AS last_login_at
  FROM teachers t
)
SELECT
  CASE
    WHEN active_weeks_90d >= 4 THEN 'power user'
    WHEN GREATEST(last_submission_at, last_assignment_at) > now() - interval '30 days' THEN 'active'
    WHEN assignments >= 2 AND essays_submitted >= 10
         AND COALESCE(GREATEST(last_submission_at, last_assignment_at), joined_at) < now() - interval '45 days'
      THEN 'stopped'
    ELSE 'tried only'
  END AS segment,
  name, email, organization, plan, schools,
  classes, assignments, essays_submitted, active_weeks_90d, active_weeks_ever,
  teacher_comments, essays_graded, reporter_chats, lesson_plan_units,
  joined_at::date AS joined, last_assignment_at::date AS last_assignment,
  last_submission_at::date AS last_submission, last_login_at::date AS last_login
FROM stats
ORDER BY
  CASE
    WHEN active_weeks_90d >= 4 THEN 1
    WHEN GREATEST(last_submission_at, last_assignment_at) > now() - interval '30 days' THEN 2
    WHEN assignments >= 2 AND essays_submitted >= 10
         AND COALESCE(GREATEST(last_submission_at, last_assignment_at), joined_at) < now() - interval '45 days' THEN 3
    ELSE 4
  END,
  active_weeks_90d DESC, essays_submitted DESC;
