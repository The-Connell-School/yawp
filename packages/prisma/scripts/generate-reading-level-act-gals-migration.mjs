#!/usr/bin/env node
/**
 * Generates GB-49 reading-level migration SQL (ACT 10th, GALS 3rd–5th).
 * Run: node packages/prisma/scripts/generate-reading-level-act-gals-migration.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UGA_SQL = readFileSync(
  join(__dirname, '../migrations/20261214190000_universal_grading_assistant_block/migration.sql'),
  'utf8'
);
const blockStart = UGA_SQL.indexOf('$uga_block$UNIVERSAL');
const blockEnd = UGA_SQL.indexOf('$uga_block$', blockStart + 1);
const UNIVERSAL_BLOCK = UGA_SQL.slice(blockStart + '$uga_block$'.length, blockEnd);

const MIGRATION_DIR = join(__dirname, '../migrations/20261215180000_reading_level_act_gals');
const BACKUP_TABLE = '_rl_act_gals_backup_20261215';
const BLOCK_LEN = UNIVERSAL_BLOCK.length;

const GALS_OLD =
  'Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.';
const GALS_NEW =
  'Start at about a 3rd to 5th grade reading level, and adjust up or down to the writing on the page.';
const ACT_LINE =
  'Start at about a 10th grade reading level, and adjust up or down to the writing on the page.';

function dq(tag, body) {
  return `$${tag}$${body}$${tag}$`;
}

const blockDq = dq('rl_block', UNIVERSAL_BLOCK);
const galsOldDq = dq('rl_gals_old', GALS_OLD);
const galsNewDq = dq('rl_gals_new', GALS_NEW);
const galsOldLike = dq('rl_gals_old_like', `%${GALS_OLD}%`);
const actLineDq = dq('rl_act_line', ACT_LINE);
const startAboutLike = dq('rl_start_about_like', '%Start at about%');
const hdrLike = dq('rl_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%');

function galsRubricSection() {
  return `-- rubric-gals-reading-level-3rd-5th

INSERT INTO "${BACKUP_TABLE}" ("table_name", "row_id", "column_name", "original", "created_at")
SELECT 'Rubric', r.id, 'schemaJson', r."schemaJson", NOW()
FROM "Rubric" r
WHERE r.name = 'gals-claims'
  AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE ${galsOldLike}
  AND NOT EXISTS (
    SELECT 1
    FROM "${BACKUP_TABLE}" b
    WHERE b."table_name" = 'Rubric'
      AND b."row_id" = r.id
      AND b."column_name" = 'schemaJson'
  );

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(replace(
      (r."schemaJson"#>>'{promptConfig,gradingInstructions}'),
      ${galsOldDq},
      ${galsNewDq}
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'gals-claims'
  AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE ${galsOldLike};`;
}

function galsAssignmentSection() {
  return `-- assignment-gals-reading-level-3rd-5th

INSERT INTO "${BACKUP_TABLE}" ("table_name", "row_id", "column_name", "original", "created_at")
SELECT 'AssignmentType', at.id, 'gradingPromptConfigJson', at."gradingPromptConfigJson", NOW()
FROM "AssignmentType" at
WHERE at."kind" = 'gals_claims'
  AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE ${galsOldLike}
  AND NOT EXISTS (
    SELECT 1
    FROM "${BACKUP_TABLE}" b
    WHERE b."table_name" = 'AssignmentType'
      AND b."row_id" = at.id
      AND b."column_name" = 'gradingPromptConfigJson'
  );

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(replace(
      (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'),
      ${galsOldDq},
      ${galsNewDq}
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'gals_claims'
  AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE ${galsOldLike};`;
}

function actAssignmentSection() {
  const instr = `(coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')`;
  return `-- assignment-act-reading-level-10th

INSERT INTO "${BACKUP_TABLE}" ("table_name", "row_id", "column_name", "original", "created_at")
SELECT 'AssignmentType', at.id, 'gradingPromptConfigJson', at."gradingPromptConfigJson", NOW()
FROM "AssignmentType" at
WHERE (
    at."kind" = 'act_writing'
    OR at.title ~* '^act writing'
  )
  AND btrim(coalesce(${instr}, '')) <> ''
  AND ${instr} LIKE ${hdrLike}
  AND ${instr} NOT LIKE ${startAboutLike}
  AND left(${instr}, ${BLOCK_LEN}) = ${blockDq}
  AND NOT EXISTS (
    SELECT 1
    FROM "${BACKUP_TABLE}" b
    WHERE b."table_name" = 'AssignmentType'
      AND b."row_id" = at.id
      AND b."column_name" = 'gradingPromptConfigJson'
  );

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN ${instr} LIKE ${hdrLike}
      AND ${instr} NOT LIKE ${startAboutLike}
      AND left(${instr}, ${BLOCK_LEN}) = ${blockDq}
    THEN ${blockDq} || E'\\n\\n' || ${actLineDq} || E'\\n\\n' || btrim(substring(${instr} from ${BLOCK_LEN} + 1))
    ELSE ${instr}
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE (
    at."kind" = 'act_writing'
    OR at.title ~* '^act writing'
  )
  AND btrim(coalesce(${instr}, '')) <> ''
  AND ${instr} LIKE ${hdrLike}
  AND ${instr} NOT LIKE ${startAboutLike}
  AND left(${instr}, ${BLOCK_LEN}) = ${blockDq};`;
}

const migrationSql = `SET lock_timeout = '5s';

-- GB-49 (Dec 2026): ACT Writing 10th-grade and GALS Claims 3rd–5th-grade per-type
-- reading-level lines. replace() / CASE guards keep admin-customized rows intact.
-- Original column values are snapshotted to "${BACKUP_TABLE}" for rollback.

CREATE TABLE IF NOT EXISTS "${BACKUP_TABLE}" (
  "table_name" TEXT NOT NULL,
  "row_id" TEXT NOT NULL,
  "column_name" TEXT NOT NULL,
  "original" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("table_name", "row_id", "column_name")
);

${galsRubricSection()}

${galsAssignmentSection()}

${actAssignmentSection()}
`;

const rollbackSql = `SET lock_timeout = '5s';

-- Restore Rubric and AssignmentType columns from the forward migration snapshot.

UPDATE "Rubric" AS r
SET
  "schemaJson" = b."original",
  "updatedAt" = NOW()
FROM "${BACKUP_TABLE}" AS b
WHERE b."table_name" = 'Rubric'
  AND b."row_id" = r.id
  AND b."column_name" = 'schemaJson';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = b."original",
  "updatedAt" = NOW()
FROM "${BACKUP_TABLE}" AS b
WHERE b."table_name" = 'AssignmentType'
  AND b."row_id" = at.id
  AND b."column_name" = 'gradingPromptConfigJson';

DROP TABLE IF EXISTS "${BACKUP_TABLE}";
`;

mkdirSync(MIGRATION_DIR, { recursive: true });
writeFileSync(join(MIGRATION_DIR, 'migration.sql'), migrationSql);
writeFileSync(join(MIGRATION_DIR, 'rollback.sql'), rollbackSql);
console.log('Wrote', MIGRATION_DIR);