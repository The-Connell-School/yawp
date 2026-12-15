/**
 * Generates idempotent SQL for prepending/upgrading the universal Grading Assistant
 * block on Rubric.schemaJson and AssignmentType.gradingPromptConfigJson.
 *
 * Rollback restores exact column snapshots from "_uga_block_backup_20261214".
 *
 * Run from repo root:
 *   cd services/web-app && bun run ../../packages/prisma/scripts/generate-universal-grading-assistant-migration.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CANONICAL_GRADING_INSTRUCTIONS_BY_KIND } from '../../../services/web-app/app/domain/grading/canonical-grading-assistant-instructions';
import {
  GALS_LEGACY_EMBEDDED_READING_LINES,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
  UNIVERSAL_READING_LEVEL_SECTION,
  typeReadingLevelLine,
} from '../../../services/web-app/app/domain/grading/universal-grading-assistant-block';

const THESIS_PRESET_UNIFIED =
  CANONICAL_GRADING_INSTRUCTIONS_BY_KIND.thesis_driven_essay;
const FIVE_PE_PRESET_UNIFIED =
  CANONICAL_GRADING_INSTRUCTIONS_BY_KIND.five_paragraph_essay;

const MIGRATION_DIR = join(
  import.meta.dir,
  '../migrations/20261214190000_universal_grading_assistant_block'
);

const BACKUP_TABLE = '_uga_block_backup_20261214';

const OLD_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.`;

const NEW_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

${UNIVERSAL_READING_LEVEL_SECTION}

WHAT YOU CAN SEE.`;

const UNIVERSAL_BLOCK_LEN = UNIVERSAL_GRADING_ASSISTANT_BLOCK.length;

const SCOPED_RUBRIC_NAMES: { name: string; readingLevel: string | null }[] = [
  { name: 'class-starter-engagement', readingLevel: '9th' },
  { name: 'short-response', readingLevel: '9th' },
  { name: 'c-e-r', readingLevel: '6th to 7th' },
  { name: 'gals-claims', readingLevel: '3rd to 5th' },
];

const SCOPED_ASSIGNMENT_KINDS: { kind: string; readingLevel: string | null }[] =
  [
    { kind: 'class_starter', readingLevel: '9th' },
    { kind: 'exit_ticket', readingLevel: '9th' },
    { kind: 'claim_evidence_reasoning', readingLevel: '6th to 7th' },
    { kind: 'five_paragraph_essay', readingLevel: '8th' },
    { kind: 'thesis_driven_essay', readingLevel: '10th' },
    { kind: 'prewriting', readingLevel: '10th' },
    { kind: 'thesis_statement', readingLevel: '10th' },
    { kind: 'act_writing', readingLevel: '10th' },
    { kind: 'gals_claims', readingLevel: '3rd to 5th' },
  ];

function dq(tag: string, body: string): string {
  return `$${tag}$${body}$${tag}$`;
}

function rubricGradingInstr(alias = 'r'): string {
  return `(${alias}."schemaJson"#>>'{promptConfig,gradingInstructions}')`;
}

function assignmentGradingInstr(alias = 'at'): string {
  return `(coalesce(${alias}."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')`;
}

function transformExpr(instrExpr: string): string {
  const universal = dq('uga_universal', UNIVERSAL_GRADING_ASSISTANT_BLOCK);
  const oldFmt = dq('uga_old_fmt', OLD_FORMAT_TO_WHAT);
  const newFmt = dq('uga_new_fmt', NEW_FORMAT_TO_WHAT);
  const headerLike = dq('uga_like', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%');
  const readingLike = dq(
    'uga_reading_like',
    '%READING LEVEL. Write feedback the student can read%'
  );

  return `CASE
    WHEN ${instrExpr} LIKE ${headerLike}
      AND ${instrExpr} NOT LIKE ${readingLike}
      AND strpos(${instrExpr}, ${oldFmt}) > 0
    THEN replace(${instrExpr}, ${oldFmt}, ${newFmt})
    WHEN btrim(coalesce(${instrExpr}, '')) <> ''
      AND ${instrExpr} NOT LIKE ${headerLike}
    THEN ${universal} || E'\\n\\n' || (${instrExpr})
    ELSE ${instrExpr}
  END`;
}

function insertReadingLevelExpr(
  instrExpr: string,
  readingLevel: string | null
): string {
  if (!readingLevel) return instrExpr;
  const line = readingLevelLine(readingLevel);
  const block = dq('uga_block', UNIVERSAL_GRADING_ASSISTANT_BLOCK);
  const lineDq = dq('uga_line', line);
  const lineLike = dq('uga_line_like', `%${line}%`);

  return `CASE
    WHEN ${instrExpr} LIKE ${dq('uga_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%')}
      AND ${instrExpr} NOT LIKE ${lineLike}
      AND left(${instrExpr}, ${UNIVERSAL_BLOCK_LEN}) = ${block}
    THEN ${block} || E'\\n\\n' || ${lineDq} || E'\\n\\n' || btrim(substring(${instrExpr} from ${UNIVERSAL_BLOCK_LEN} + 1))
    ELSE ${instrExpr}
  END`;
}

function rubricNamesList(): string {
  return SCOPED_RUBRIC_NAMES.map((r) => `'${r.name}'`).join(', ');
}

function readingLevelLine(phrase: string): string {
  return typeReadingLevelLine(phrase);
}

function assignmentKindsList(): string {
  return SCOPED_ASSIGNMENT_KINDS.map((k) => `'${k.kind}'`).join(', ');
}

function libraryRubricWhere(alias = 'r'): string {
  return `${alias}.name IN (${rubricNamesList()})`;
}

function toJsonbTextDollar(tag: string, body: string): string {
  return `to_jsonb((${dq(tag, body)})::text)`;
}

function stripLegacyGalsCerExpr(instrExpr: string): string {
  let expr = instrExpr;
  for (const [index, line] of GALS_LEGACY_EMBEDDED_READING_LINES.entries()) {
    expr = `replace(${expr}, ${dq(`uga_gals_legacy_${index}`, line)}, '')`;
  }
  return expr;
}

function backupRubric(whereSql: string): string {
  return `
INSERT INTO "${BACKUP_TABLE}" ("table_name", "row_id", "column_name", "original", "created_at")
SELECT 'Rubric', r.id, 'schemaJson', r."schemaJson", NOW()
FROM "Rubric" r
WHERE ${whereSql}
  AND NOT EXISTS (
    SELECT 1
    FROM "${BACKUP_TABLE}" b
    WHERE b."table_name" = 'Rubric'
      AND b."row_id" = r.id
      AND b."column_name" = 'schemaJson'
  );
`;
}

function backupAssignmentType(whereSql: string): string {
  return `
INSERT INTO "${BACKUP_TABLE}" ("table_name", "row_id", "column_name", "original", "created_at")
SELECT 'AssignmentType', at.id, 'gradingPromptConfigJson', at."gradingPromptConfigJson", NOW()
FROM "AssignmentType" at
WHERE ${whereSql}
  AND NOT EXISTS (
    SELECT 1
    FROM "${BACKUP_TABLE}" b
    WHERE b."table_name" = 'AssignmentType'
      AND b."row_id" = at.id
      AND b."column_name" = 'gradingPromptConfigJson'
  );
`;
}

function rubricUpdate(comment: string, whereSql: string, instrExpr: string): string {
  return `
-- ${comment}
${backupRubric(whereSql)}
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${instrExpr}),
    true
  ),
  "updatedAt" = NOW()
WHERE ${whereSql};
`;
}

function assignmentUpdate(
  comment: string,
  whereSql: string,
  instrExpr: string
): string {
  return `
-- ${comment}
${backupAssignmentType(whereSql)}
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${instrExpr}),
    true
  ),
  "updatedAt" = NOW()
WHERE ${whereSql};
`;
}

function assignmentReplaceConfig(comment: string, whereSql: string, newConfigExpr: string) {
  return `
-- ${comment}
${backupAssignmentType(whereSql)}
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = ${newConfigExpr},
  "updatedAt" = NOW()
WHERE ${whereSql};
`;
}

function buildMigrationSql(): string {
  let sql = `SET lock_timeout = '5s';

-- Brian Connell (Dec 2026): prepend the universal Grading Assistant block to each
-- in-scope built-in library rubric (canonical Rubric.name only; no owner on Rubric)
-- and assignment-type prompt, upgrade older copies that lack READING LEVEL, and
-- insert each type's per-assignment reading-level line once. replace() and CASE
-- guards keep admin edits outside these patterns intact. Original column values
-- are snapshotted to "${BACKUP_TABLE}" for rollback.

CREATE TABLE IF NOT EXISTS "${BACKUP_TABLE}" (
  "table_name" TEXT NOT NULL,
  "row_id" TEXT NOT NULL,
  "column_name" TEXT NOT NULL,
  "original" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("table_name", "row_id", "column_name")
);
`;

  const rubricPartialWhere = `${libraryRubricWhere('r')}
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> ''`;
  sql += rubricUpdate(
    'rubric-partial-upgrade',
    rubricPartialWhere,
    transformExpr(rubricGradingInstr('r'))
  );

  for (const { name, readingLevel } of SCOPED_RUBRIC_NAMES) {
    if (!readingLevel) continue;
    const where = `r.name = '${name}'
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> ''`;
    sql += rubricUpdate(
      `rubric-reading-level-${name}`,
      where,
      insertReadingLevelExpr(rubricGradingInstr('r'), readingLevel)
    );
  }

  const assignmentPartialWhere = `at."kind" IN (${assignmentKindsList()})
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) <> ''`;
  sql += assignmentUpdate(
    'assignment-type-partial-upgrade',
    assignmentPartialWhere,
    transformExpr(assignmentGradingInstr('at'))
  );

  for (const { kind, readingLevel } of SCOPED_ASSIGNMENT_KINDS) {
    if (!readingLevel) continue;
    const where = `at."kind" = '${kind}'
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) <> ''`;
    sql += assignmentUpdate(
      `assignment-reading-level-${kind}`,
      where,
      insertReadingLevelExpr(assignmentGradingInstr('at'), readingLevel)
    );
  }

  const fivePeReplaceWhere = `at."kind" = 'five_paragraph_essay'
  AND ${assignmentGradingInstr('at')} LIKE ${dq('uga_6th_like', `%${readingLevelLine('6th')}%`)}`;
  sql += assignmentUpdate(
    'five-paragraph-reading-level-replace',
    fivePeReplaceWhere,
    `replace(
      ${assignmentGradingInstr('at')},
      ${dq('uga_6th', readingLevelLine('6th'))},
      ${dq('uga_8th', readingLevelLine('8th'))}
    )`
  );

  const galsCerWhere = `${libraryRubricWhere('r')}
  AND r.name IN ('gals-claims', 'c-e-r')
  AND (
    ${rubricGradingInstr('r')} LIKE ${dq('uga_gals_like_a', '%3rd to 5th%')}
    OR ${rubricGradingInstr('r')} LIKE ${dq('uga_gals_like_b', '%3rd through 5th%')}
    OR ${rubricGradingInstr('r')} LIKE ${dq('uga_cer_like', '%Write feedback the student can read on their own: about a%grade reading level%')}
  )`;
  sql += rubricUpdate(
    'gals-cer-legacy-embedded-reading',
    galsCerWhere,
    stripLegacyGalsCerExpr(rubricGradingInstr('r'))
  );

  const thesisPresetWhere = `at."kind" = 'thesis_driven_essay'
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) = ''
  AND at."gradingPromptConfigJson"#>>'{instructionsPreset}' = 'legacy_thesis_driven_essay'`;
  sql += assignmentReplaceConfig(
    'thesis-preset-to-unified',
    thesisPresetWhere,
    `(coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'instructionsPreset')
    || jsonb_build_object('gradingInstructions', ${toJsonbTextDollar('uga_thesis_preset', THESIS_PRESET_UNIFIED)})`
  );

  const fivePePresetWhere = `at."kind" = 'five_paragraph_essay'
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) = ''
  AND at."gradingPromptConfigJson"#>>'{instructionsPreset}' = 'legacy_thesis_driven_essay'`;
  sql += assignmentReplaceConfig(
    'five-paragraph-preset-to-unified',
    fivePePresetWhere,
    `(coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'instructionsPreset')
    || jsonb_build_object('gradingInstructions', ${toJsonbTextDollar('uga_five_pe_preset', FIVE_PE_PRESET_UNIFIED)})`
  );

  return sql;
}

function buildRollbackSql(): string {
  return `SET lock_timeout = '5s';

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
}

mkdirSync(MIGRATION_DIR, { recursive: true });
writeFileSync(join(MIGRATION_DIR, 'migration.sql'), buildMigrationSql(), 'utf8');
writeFileSync(join(MIGRATION_DIR, 'rollback.sql'), buildRollbackSql(), 'utf8');
console.log(`Wrote ${MIGRATION_DIR}`);