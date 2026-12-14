/**
 * Generates idempotent SQL for prepending/upgrading the universal Grading Assistant
 * block on Rubric.schemaJson and AssignmentType.gradingPromptConfigJson.
 *
 * Run from repo root:
 *   cd services/web-app && bun run ../../packages/prisma/scripts/generate-universal-grading-assistant-migration.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
  UNIVERSAL_READING_LEVEL_SECTION,
} from '../../../services/web-app/app/domain/grading/universal-grading-assistant-block';

const MIGRATION_DIR = join(
  import.meta.dir,
  '../migrations/20261214190000_universal_grading_assistant_block'
);

const OLD_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.`;

const NEW_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

${UNIVERSAL_READING_LEVEL_SECTION}

WHAT YOU CAN SEE.`;

const UNIVERSAL_TAIL =
  "If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.";

const SCOPED_RUBRIC_NAMES: { name: string; readingLevel: string | null }[] = [
  { name: 'class-starter-engagement', readingLevel: '9th' },
  { name: 'short-response', readingLevel: '9th' },
  { name: 'c-e-r', readingLevel: '6th to 7th' },
  { name: 'gals-claims', readingLevel: '6th to 7th' },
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
    { kind: 'act_writing', readingLevel: null },
    { kind: 'gals_claims', readingLevel: '6th to 7th' },
  ];

function dq(tag: string, body: string): string {
  return `$${tag}$${body}$${tag}$`;
}

function readingLevelLine(phrase: string): string {
  return `Start at about a ${phrase} grade reading level, and adjust up or down to the writing on the page.`;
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
    THEN ${universal} || E'\\n\\n' || ${instrExpr}
    ELSE ${instrExpr}
  END`;
}

function insertReadingLevelExpr(
  instrExpr: string,
  readingLevel: string | null
): string {
  if (!readingLevel) return instrExpr;
  const line = readingLevelLine(readingLevel);
  const tail = dq('uga_tail', UNIVERSAL_TAIL);
  const insertAfter = dq('uga_insert_after', `${UNIVERSAL_TAIL}\n\n${line}`);
  const lineLike = dq('uga_line_like', `%${line}%`);

  return `CASE
    WHEN ${instrExpr} LIKE ${dq('uga_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%')}
      AND ${instrExpr} NOT LIKE ${lineLike}
      AND strpos(${instrExpr}, ${tail}) > 0
    THEN replace(${instrExpr}, ${tail}, ${insertAfter})
    ELSE ${instrExpr}
  END`;
}

function rubricNamesList(): string {
  return SCOPED_RUBRIC_NAMES.map((r) => `'${r.name}'`).join(', ');
}

function assignmentKindsList(): string {
  return SCOPED_ASSIGNMENT_KINDS.map((k) => `'${k.kind}'`).join(', ');
}

function buildMigrationSql(): string {
  let sql = `SET lock_timeout = '5s';

-- Brian Connell (Dec 2026): prepend the universal Grading Assistant block to each
-- in-scope built-in rubric and assignment-type prompt, upgrade older copies that
-- lack READING LEVEL, and insert each type's per-assignment reading-level line once.
-- replace() and CASE guards keep admin edits outside these patterns intact.
`;

  sql += `
-- rubric-partial-upgrade
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${transformExpr(`r."schemaJson"#>>'{promptConfig,gradingInstructions}'`)}),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN (${rubricNamesList()})
  AND btrim(coalesce(r."schemaJson"#>>'{promptConfig,gradingInstructions}', '')) <> '';
`;

  for (const { name, readingLevel } of SCOPED_RUBRIC_NAMES) {
    if (!readingLevel) continue;
    const instr = `r."schemaJson"#>>'{promptConfig,gradingInstructions}'`;
    sql += `
-- rubric-reading-level-${name}
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${insertReadingLevelExpr(instr, readingLevel)}),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = '${name}'
  AND btrim(coalesce(r."schemaJson"#>>'{promptConfig,gradingInstructions}', '')) <> '';
`;
  }

  sql += `
-- assignment-type-partial-upgrade
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${transformExpr(`at."gradingPromptConfigJson"#>>'{gradingInstructions}'`)}),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN (${assignmentKindsList()})
  AND btrim(coalesce(at."gradingPromptConfigJson"#>>'{gradingInstructions}', '')) <> '';
`;

  for (const { kind, readingLevel } of SCOPED_ASSIGNMENT_KINDS) {
    if (!readingLevel) continue;
    const instr = `at."gradingPromptConfigJson"#>>'{gradingInstructions}'`;
    sql += `
-- assignment-reading-level-${kind}
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${insertReadingLevelExpr(instr, readingLevel)}),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = '${kind}'
  AND btrim(coalesce(at."gradingPromptConfigJson"#>>'{gradingInstructions}', '')) <> '';
`;
  }

  sql += `
-- five-paragraph-reading-level-replace
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(replace(
      at."gradingPromptConfigJson"#>>'{gradingInstructions}',
      ${dq('uga_6th', readingLevelLine('6th'))},
      ${dq('uga_8th', readingLevelLine('8th'))}
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND at."gradingPromptConfigJson"#>>'{gradingInstructions}' LIKE ${dq('uga_6th_like', `%${readingLevelLine('6th')}%`)};

-- cer-gals-legacy-reading-feedback
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(replace(
      r."schemaJson"#>>'{promptConfig,gradingInstructions}',
      ${dq('uga_gals_old', "Write feedback the student can read on their own: about a 3rd through 5th grade reading level. Keep sentences short.")},
      ''
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN ('gals-claims')
  AND r."schemaJson"#>>'{promptConfig,gradingInstructions}' LIKE ${dq('uga_gals_like', '%3rd through 5th%')};
`;

  return sql;
}

function buildRollbackSql(): string {
  const oldFmt = dq('uga_rb_old_fmt', OLD_FORMAT_TO_WHAT);
  const newFmt = dq('uga_rb_new_fmt', NEW_FORMAT_TO_WHAT);
  const universal = dq('uga_rb_universal', UNIVERSAL_GRADING_ASSISTANT_BLOCK);
  const prefix = `${UNIVERSAL_GRADING_ASSISTANT_BLOCK}\n\n`;
  const prefixDq = dq('uga_rb_prefix', prefix);
  const headerLike = dq('uga_rb_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%');
  const readingLike = dq(
    'uga_rb_reading_like',
    '%READING LEVEL. Write feedback the student can read%'
  );

  const rollbackInstr = (expr: string) => `CASE
    WHEN ${expr} LIKE ${headerLike}
      AND strpos(${expr}, ${prefixDq}) = 1
    THEN substring(${expr} from ${prefix.length + 1})
    WHEN ${expr} LIKE ${headerLike}
      AND ${expr} LIKE ${readingLike}
      AND strpos(${expr}, ${newFmt}) > 0
    THEN replace(${expr}, ${newFmt}, ${oldFmt})
    ELSE ${expr}
  END`;

  return `SET lock_timeout = '5s';

-- Roll back universal block prepend and READING LEVEL section insert when the
-- text still matches the migration patterns. Per-type reading-level lines that
-- were added after the universal tail are not removed.

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${rollbackInstr(`r."schemaJson"#>>'{promptConfig,gradingInstructions}'`)}),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN (${rubricNamesList()})
  AND btrim(coalesce(r."schemaJson"#>>'{promptConfig,gradingInstructions}', '')) <> '';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${rollbackInstr(`at."gradingPromptConfigJson"#>>'{gradingInstructions}'`)}),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN (${assignmentKindsList()})
  AND btrim(coalesce(at."gradingPromptConfigJson"#>>'{gradingInstructions}', '')) <> '';
`;
}

mkdirSync(MIGRATION_DIR, { recursive: true });
writeFileSync(join(MIGRATION_DIR, 'migration.sql'), buildMigrationSql(), 'utf8');
writeFileSync(join(MIGRATION_DIR, 'rollback.sql'), buildRollbackSql(), 'utf8');
console.log(`Wrote ${MIGRATION_DIR}`);