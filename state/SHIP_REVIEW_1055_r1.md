# Ship Review r1 — PR #1055

**PR:** https://github.com/The-Connell-School/yawp/pull/1055
**Title:** fix: match dashboard class card document count to the class page
**Branch:** `cursor/class-card-document-count-f4ac`
**Base:** `main`
**Product head:** `071b0735c5967a7b047266bb8533dea91c680b62`
**Reviewer:** Cloud Agent (author review of this change; no `.cursor/skills` Ship Review skill in the repo)
**Date:** 2026-12-03

**SHIP** (pending exact-head CI green)

The dashboard class card and the class page were counting different sets of documents. This makes the card use the class page's set. No schema change, no feature flag, no change to assignment deletion. Rollback is revert.

---

## Root cause

`getTeacherClassCardStats` counted non-deleted documents whose `classAssignment.classId` was the class, plus Try-it previews. The class page header uses `classDocuments.length`, which is `buildClassDocumentScope` plus two queries:

- in-progress drafts: not deleted, not archived, no active submission, AP History hidden
- documents with an active submission (`unsubmittedAt` null), kept when archived unless they are Try-it previews

That scope includes same-year documents with `classAssignmentId` null for students enrolled in the class, and `DocumentClassForensic` rows. Those are the "Untitled draft" rows with no assignment. 45 of them plus 6 still-linked documents is 51 on the class page and 6 on the card.

The correct number is the class page's. The card's Documents tab links to that list.

Needs-grading and ready-to-release are derived from the same document read. An unlinked submitted paper now counts there too. A student enrolled in two classes in the same school year is listed on both class pages, so the dashboard's summed needs-grading chip can count that one paper twice. Linked documents cannot be in two classes, so this double count is new and matches the two class pages.

---

## What changed

`buildClassListedDocumentsWhere` is the class page's unfiltered document set. The card loads each class's school year, enrolled memberships, and forensic document ids, queries that set once, and attributes a row back to every class that would list it.

`changeAssignmentClasses` is unchanged. It already refuses to detach a class once a document points at that deployment. This PR does not block deletion and does not add archive.

---

## Tests (reviewer-executed)

```text
bun test app/utils/class-assignment-scope.server.test.ts \
  app/utils/teacher-class-card-stats.server.test.ts \
  app/routes/app._index/route.test.ts \
  app/routes/app.my-classes._index/route.test.ts
→ 42 pass, 0 fail
```

`./bin/project verify --profile prepush --json` on the product commit → exit 0 (web-app `tsc`, 59s).

Not browser-tested. The change is the query behind the card number. The regression test asserts the query includes same-year unlinked documents and that a prior-year unlinked document is not counted.

---

## Forensics (read-only; production was not connected)

Brian's hunch is right about how a document loses both foreign keys, and incomplete about documents that are created with both null.

`Document.assignmentId` and `Document.classAssignmentId` are `onDelete: SetNull`. No application update sets either column to null. No migration nulls them. The 2026-06-12 migration backfills `classAssignmentId`.

Deletes that clear the keys:

| Path | What it deletes | Student documents |
| --- | --- | --- |
| `deleteClassAssignmentDeployment`, called by the class page (`intent=delete-assignment` and `delete-assignments`) and My Assignments (`intent=delete-assignments`) | `ClassAssignment`. The `Assignment` row goes too when it has no deployments left. | Kept. Both FKs become null when the assignment row is deleted. Shared group work throws and nothing is deleted. |
| `removeLockedPreviewSampleAssignments` | Locked-preview samples titled Opening Lines, Community Gardens — Prewriting, and Community Gardens — Thesis. | Same SetNull, and this path does not check for student work. |
| `changeAssignmentClasses` | A `ClassAssignment` only when no document has that `classAssignmentId`. | Not orphaned. The removal is refused. |
| Deleting a `Class` | Cascades `ClassAssignment`. | `classAssignmentId` becomes null. `assignmentId` stays, because the `Assignment` row is not deleted. The class page still shows the assignment title. |

Created with both foreign keys already null:

| Path | Who | Title |
| --- | --- | --- |
| Assignment-type "New" action, before `a2680cee` (2026-08-25 17:05 UTC) | Students and teachers | `''`, rendered as "Untitled draft" |
| Same action after that commit | Teachers only | `''`. The membership is the teacher's, so the row is not on a class page unless that membership is on the student roster. |
| `lti.launch` | The launched membership | `LTI: …`, not "Untitled draft" |

A delete does not clear `Document.title`. A non-blank title with both foreign keys null is strong evidence the assignment was deleted. A blank title is a free write, or an assignment whose title was empty when the document was created. `Submission.title` and `DocumentWriteJournal.title` keep whatever title was current at submit time.

Nothing records an ordinary teacher delete. `Document.updatedAt` is not a Prisma `@updatedAt` and no trigger maintains it, so `ON DELETE SET NULL` does not change it. It is the last save, which can be before or after the delete. `InternalImpersonationEvent` stores `row.deleted` only while an impersonation session is open, and only the primary key, not the old row. `AssignmentClassIdForensic` still maps assignment id to class id from the 2026-06-12 migration, with `capturedAt` equal to migration time. PostHog is not sent an assignment-deleted event. The clock that can name a person is the app server access log: `POST /app/my-classes/cmvtn0f5100re01lbklioa1w0` with `intent=delete-assignment` or `delete-assignments`, and `POST /app/assignments` with `intent=delete-assignments`.

### SQL an operator can run (read-only)

`_ClassStudents.A` is `Class.id` and `B` is `OrgMembership.id`. Artifact values are the Postgres enum labels (`student`, `assignment-group`, `teacher-assignment-preview`). School-year bounds are July 1 UTC, matching `schoolYearDateRange`. Confirm `Class.schoolYear` is `YYYY-YYYY` before running the year math.

```sql
-- (a) Class-page count vs both-null rows for this class.
WITH klass AS (
  SELECT c.id,
    c."schoolYear",
    make_timestamptz(split_part(c."schoolYear", '-', 1)::int, 7, 1, 0, 0, 0, 'UTC') AS year_start,
    make_timestamptz(split_part(c."schoolYear", '-', 1)::int + 1, 7, 1, 0, 0, 0, 'UTC') AS year_end
  FROM "Class" c
  WHERE c.id = 'cmvtn0f5100re01lbklioa1w0'
    AND c."schoolYear" ~ '^[0-9]{4}-[0-9]{4}$'
),
enrolled AS (
  SELECT cs."B" AS membership_id
  FROM "_ClassStudents" cs
  JOIN klass k ON k.id = cs."A"
),
listed AS (
  SELECT d.*
  FROM "Document" d
  CROSS JOIN klass k
  WHERE d."deletedAt" IS NULL
    AND (
      (
        d."artifactKind" = 'student'
        AND EXISTS (
          SELECT 1
          FROM "ClassAssignment" ca
          JOIN "OrgMembership" m ON m.id = d."membershipId" AND m.role = 'STUDENT'
          WHERE ca.id = d."classAssignmentId" AND ca."classId" = k.id
        )
      )
      OR (
        d."artifactKind" = 'assignment-group'
        AND EXISTS (
          SELECT 1 FROM "ClassAssignment" ca
          WHERE ca.id = d."classAssignmentId" AND ca."classId" = k.id
        )
      )
      OR (
        d."artifactKind" = 'teacher-assignment-preview'
        AND EXISTS (
          SELECT 1 FROM "ClassAssignment" ca
          WHERE ca.id = d."teacherPreviewClassAssignmentId" AND ca."classId" = k.id
        )
      )
      OR (
        d."classAssignmentId" IS NULL
        AND d."createdAt" >= k.year_start
        AND d."createdAt" < k.year_end
        AND d."membershipId" IN (SELECT membership_id FROM enrolled)
      )
      OR d.id IN (
        SELECT f."documentId" FROM "DocumentClassForensic" f WHERE f."oldClassId" = k.id
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM "Assignment" a
      JOIN "AssignmentType" t ON t.id = a."assignmentTypeId"
      WHERE a.id = d."assignmentId" AND t."systemKey" = 'ap_history_essay'
    )
    AND (
      (
        d."archivedAt" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "Submission" s
          WHERE s."documentId" = d.id AND s."unsubmittedAt" IS NULL
        )
      )
      OR (
        EXISTS (
          SELECT 1 FROM "Submission" s
          WHERE s."documentId" = d.id AND s."unsubmittedAt" IS NULL
        )
        AND (
          d."archivedAt" IS NULL
          OR d."artifactKind" <> 'teacher-assignment-preview'
        )
      )
    )
)
SELECT
  count(*) AS class_page_documents,
  count(*) FILTER (
    WHERE "assignmentId" IS NULL AND "classAssignmentId" IS NULL
  ) AS both_fks_null,
  count(*) FILTER (
    WHERE "assignmentId" IS NULL
      AND "classAssignmentId" IS NULL
      AND btrim(coalesce(title, '')) = ''
  ) AS both_null_and_blank_title,
  count(*) FILTER (
    WHERE "classAssignmentId" IS NOT NULL
      OR "teacherPreviewClassAssignmentId" IS NOT NULL
  ) AS still_on_a_deployment
FROM listed;
```

```sql
-- The count the card used before this PR (any non-deleted document on a
-- deployment or Try-it preview, including archived drafts and AP History).
SELECT count(*) AS previous_card_count
FROM "Document" d
WHERE d."deletedAt" IS NULL
  AND (
    EXISTS (
      SELECT 1 FROM "ClassAssignment" ca
      WHERE ca.id = d."classAssignmentId"
        AND ca."classId" = 'cmvtn0f5100re01lbklioa1w0'
    )
    OR (
      d."artifactKind" = 'teacher-assignment-preview'
      AND EXISTS (
        SELECT 1 FROM "ClassAssignment" ca
        WHERE ca.id = d."teacherPreviewClassAssignmentId"
          AND ca."classId" = 'cmvtn0f5100re01lbklioa1w0'
      )
    )
  );
```

```sql
-- Blank title vs preserved title, and whether the row predates the
-- student free-write block (commit a2680cee, 2026-08-25 17:05 UTC;
-- production flipped when that commit deployed).
WITH klass AS (
  SELECT c.id,
    make_timestamptz(split_part(c."schoolYear", '-', 1)::int, 7, 1, 0, 0, 0, 'UTC') AS year_start,
    make_timestamptz(split_part(c."schoolYear", '-', 1)::int + 1, 7, 1, 0, 0, 0, 'UTC') AS year_end
  FROM "Class" c
  WHERE c.id = 'cmvtn0f5100re01lbklioa1w0'
    AND c."schoolYear" ~ '^[0-9]{4}-[0-9]{4}$'
)
SELECT
  d.id,
  d.title AS document_title,
  d."createdAt",
  d."updatedAt",
  d."artifactKind",
  m.role,
  u.email,
  d."createdAt" < timestamptz '2026-08-25 17:05:04+00' AS created_before_free_write_block,
  (
    SELECT s.title FROM "Submission" s
    WHERE s."documentId" = d.id
    ORDER BY s."submittedAt" DESC NULLS LAST
    LIMIT 1
  ) AS latest_submission_title,
  (
    SELECT j.title FROM "DocumentWriteJournal" j
    WHERE j."documentId" = d.id AND j."eventType" = 'document.submit'
    ORDER BY j."createdAt" DESC
    LIMIT 1
  ) AS submit_journal_title
FROM "Document" d
JOIN klass k ON true
LEFT JOIN "OrgMembership" m ON m.id = d."membershipId"
LEFT JOIN "User" u ON u.id = m."userId"
WHERE d."deletedAt" IS NULL
  AND d."assignmentId" IS NULL
  AND d."classAssignmentId" IS NULL
  AND d."createdAt" >= k.year_start
  AND d."createdAt" < k.year_end
  AND d."membershipId" IN (SELECT cs."B" FROM "_ClassStudents" cs WHERE cs."A" = k.id)
ORDER BY d."createdAt";
```

```sql
-- (b) When / who. This cannot see a normal teacher delete.
-- Assignments placed in this class on 2026-06-12 that are now gone.
-- capturedAt is the migration, not the delete.
SELECT f."assignmentId", f."capturedAt"
FROM "AssignmentClassIdForensic" f
LEFT JOIN "Assignment" a ON a.id = f."assignmentId"
WHERE f."classId" = 'cmvtn0f5100re01lbklioa1w0'
  AND a.id IS NULL;

-- Impersonated deletes of those assignment ids, plus the rest of that request
-- (the ClassAssignment delete is a separate row in the same requestId).
WITH doomed AS (
  SELECT DISTINCT e."requestId"
  FROM "InternalImpersonationEvent" e
  JOIN "AssignmentClassIdForensic" f
    ON e."resourceType" = 'Assignment'
   AND e.action = 'row.deleted'
   AND position(f."assignmentId" in e."resourceId") > 0
  WHERE f."classId" = 'cmvtn0f5100re01lbklioa1w0'
    AND e."requestId" IS NOT NULL
)
SELECT e."createdAt", e."actorId", e."userId", e.action,
  e."resourceType", e."resourceId", e."requestAction"
FROM "InternalImpersonationEvent" e
JOIN doomed d ON d."requestId" = e."requestId"
ORDER BY e."createdAt";
```

If both result sets are empty, the delete was a teacher action in the app and the evidence is the access log, not the database. A non-blank `document_title` or `latest_submission_title` on a both-null row still says the assignment existed. A blank title on a row created before the free-write block can be a free write with no delete at all.

## Archive, not built

Same shape as the class-change block: before `classAssignment.delete`, if any document has that `classAssignmentId` or `teacherPreviewClassAssignmentId`, throw a 409 and tell the teacher the assignment has student work. Point them at archive. Archive is a new nullable timestamp on `ClassAssignment`, behind a feature flag, that hides the assignment from My Assignments and the student list and leaves the document foreign keys set. Keep writing the current delete path until that flag has been on in production. The confirmation copy ("student documents will remain") is accurate and easy to misread as a safe way to clean up.

## Merge recommendation

**Approve merge to `main` after exact-head CI is green.** No schema, billing, or auth change. Revert the commit to roll back.
