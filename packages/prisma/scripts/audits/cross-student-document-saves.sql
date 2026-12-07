-- Read-only audit: did a teacher's editor save one student's essay into
-- another student's document?
--
-- Bug: on /app/documents/:id, a teacher's prev/next (or student picker) moved
-- to the next student's page without remounting the editor. The page showed
-- the previous student's essay, and any comment mark the teacher added there
-- autosaved that essay into the next student's document.
--
-- This finds accepted document.save writes made by someone other than the
-- document's owner whose text matches a DIFFERENT student's document (its
-- current text or any saved revision) in the same assignment. Each row is one
-- suspected overwrite. `restore_from_journal_id` / `restore_text_preview` show
-- the owner's last accepted save before the bad write, and
-- `restore_from_revision_id` the last saved revision before it, as recovery
-- sources.
--
-- Run against a read replica or with a read-only role. It changes nothing.

WITH non_owner_saves AS (
  SELECT
    j.id               AS journal_id,
    j."createdAt"      AS saved_at,
    j."documentId"     AS document_id,
    j."userId"         AS writer_user_id,
    j."membershipId"   AS writer_membership_id,
    j."resultingRevision" AS resulting_revision,
    j.text             AS saved_text,
    d."membershipId"   AS owner_membership_id,
    d."assignmentId"   AS assignment_id,
    d."classAssignmentId" AS class_assignment_id
  FROM "DocumentWriteJournal" j
  JOIN "Document" d ON d.id = j."documentId"
  WHERE j."eventType" = 'document.save'
    AND j.status = 'accepted'
    AND j."membershipId" IS DISTINCT FROM d."membershipId"
    AND COALESCE(j.metadata ->> 'noChange', 'false') <> 'true'
    AND length(btrim(j.text)) >= 20
)
SELECT
  s.saved_at,
  s.document_id                    AS overwritten_document_id,
  owner_user.name                  AS overwritten_student,
  writer_user.name                 AS saved_by,
  m.source_document_id,
  source_user.name                 AS essay_actually_from,
  s.resulting_revision,
  left(s.saved_text, 80)           AS saved_text_preview,
  restore.id                       AS restore_from_journal_id,
  left(restore.text, 80)           AS restore_text_preview,
  restore_rev.id                   AS restore_from_revision_id,
  left(restore_rev.text, 80)       AS restore_revision_preview,
  d_now.revision                   AS current_revision,
  (md5(COALESCE(d_now.text, '')) = md5(s.saved_text)) AS still_shows_wrong_essay
FROM non_owner_saves s
JOIN LATERAL (
  SELECT o.id AS source_document_id, o."membershipId" AS source_membership_id
  FROM "Document" o
  WHERE o.id <> s.document_id
    AND o."membershipId" <> s.owner_membership_id
    AND (
      (s.class_assignment_id IS NOT NULL AND o."classAssignmentId" = s.class_assignment_id)
      OR (s.assignment_id IS NOT NULL AND o."assignmentId" = s.assignment_id)
    )
    AND (
      md5(COALESCE(o.text, '')) = md5(s.saved_text)
      OR EXISTS (
        SELECT 1 FROM "DocumentRevision" r
        WHERE r."documentId" = o.id AND md5(r.text) = md5(s.saved_text)
      )
    )
  LIMIT 1
) m ON true
JOIN "Document" d_now ON d_now.id = s.document_id
LEFT JOIN "OrgMembership" owner_m ON owner_m.id = s.owner_membership_id
LEFT JOIN "User" owner_user ON owner_user.id = owner_m."userId"
LEFT JOIN "User" writer_user ON writer_user.id = s.writer_user_id
LEFT JOIN "OrgMembership" source_m ON source_m.id = m.source_membership_id
LEFT JOIN "User" source_user ON source_user.id = source_m."userId"
LEFT JOIN LATERAL (
  SELECT pj.id, pj.text
  FROM "DocumentWriteJournal" pj
  WHERE pj."documentId" = s.document_id
    AND pj.status = 'accepted'
    AND pj."eventType" = 'document.save'
    AND pj."membershipId" = s.owner_membership_id
    AND pj."createdAt" < s.saved_at
  ORDER BY pj."createdAt" DESC
  LIMIT 1
) restore ON true
LEFT JOIN LATERAL (
  SELECT r.id, r.text
  FROM "DocumentRevision" r
  WHERE r."documentId" = s.document_id
    AND r."createdAt" < s.saved_at
    AND md5(r.text) <> md5(s.saved_text)
  ORDER BY r."createdAt" DESC
  LIMIT 1
) restore_rev ON true
ORDER BY s.saved_at DESC;
