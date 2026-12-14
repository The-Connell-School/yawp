/**
 * Generates idempotent SQL for prepending/upgrading the universal Grading Assistant
 * block on Rubric.schemaJson and AssignmentType.gradingPromptConfigJson.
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
  const bodyStart = UNIVERSAL_GRADING_ASSISTANT_BLOCK.length + 1;

  return `CASE
    WHEN ${instrExpr} LIKE ${dq('uga_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%')}
      AND ${instrExpr} NOT LIKE ${lineLike}
    THEN ${block} || E'\\n\\n' || ${lineDq} || E'\\n\\n' || btrim(substring(${instrExpr} from ${bodyStart}))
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
  // Canonical library rubric names are unique; archivedAt is not referenced here
  // so this migration still applies when earlier migrations (e.g. daily-pages) are absent in tests.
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

function buildMigrationSql(): string {
  let sql = `SET lock_timeout = '5s';

-- Brian Connell (Dec 2026): prepend the universal Grading Assistant block to each
-- in-scope built-in library rubric (canonical Rubric.name only; no owner on Rubric)
-- and assignment-type prompt, upgrade older copies that lack READING LEVEL, and
-- insert each type's per-assignment reading-level line once. replace() and CASE
-- guards keep admin edits outside these patterns intact.
`;

  sql += `
-- rubric-partial-upgrade
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${transformExpr(rubricGradingInstr('r'))}),
    true
  ),
  "updatedAt" = NOW()
WHERE ${libraryRubricWhere('r')}
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> '';
`;

  for (const { name, readingLevel } of SCOPED_RUBRIC_NAMES) {
    if (!readingLevel) continue;
    const instr = rubricGradingInstr('r');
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
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> '';
`;
  }

  sql += `
-- assignment-type-partial-upgrade
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${transformExpr(assignmentGradingInstr('at'))}),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN (${assignmentKindsList()})
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) <> '';
`;

  for (const { kind, readingLevel } of SCOPED_ASSIGNMENT_KINDS) {
    if (!readingLevel) continue;
    const instr = assignmentGradingInstr('at');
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
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) <> '';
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
      ${assignmentGradingInstr('at')},
      ${dq('uga_6th', readingLevelLine('6th'))},
      ${dq('uga_8th', readingLevelLine('8th'))}
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND ${assignmentGradingInstr('at')} LIKE ${dq('uga_6th_like', `%${readingLevelLine('6th')}%`)};

-- gals-cer-legacy-embedded-reading
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${stripLegacyGalsCerExpr(rubricGradingInstr('r'))}),
    true
  ),
  "updatedAt" = NOW()
WHERE ${libraryRubricWhere('r')}
  AND r.name IN ('gals-claims', 'c-e-r')
  AND (
    ${rubricGradingInstr('r')} LIKE ${dq('uga_gals_like_a', '%3rd to 5th%')}
    OR ${rubricGradingInstr('r')} LIKE ${dq('uga_gals_like_b', '%3rd through 5th%')}
    OR ${rubricGradingInstr('r')} LIKE ${dq('uga_cer_like', '%Write feedback the student can read on their own: about a%grade reading level%')}
  );

-- thesis-preset-to-unified
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'instructionsPreset')
    || jsonb_build_object('gradingInstructions', ${toJsonbTextDollar('uga_thesis_preset', THESIS_PRESET_UNIFIED)}),
  "updatedAt" = NOW()
WHERE at."kind" = 'thesis_driven_essay'
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) = ''
  AND at."gradingPromptConfigJson"#>>'{instructionsPreset}' = 'legacy_thesis_driven_essay';

-- five-paragraph-preset-to-unified
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'instructionsPreset')
    || jsonb_build_object('gradingInstructions', ${toJsonbTextDollar('uga_five_pe_preset', FIVE_PE_PRESET_UNIFIED)}),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) = ''
  AND at."gradingPromptConfigJson"#>>'{instructionsPreset}' = 'legacy_thesis_driven_essay';
`;

  return sql;
}

function buildRollbackSql(): string {
  const oldFmt = dq('uga_rb_old_fmt', OLD_FORMAT_TO_WHAT);
  const newFmt = dq('uga_rb_new_fmt', NEW_FORMAT_TO_WHAT);
  const headerLike = dq('uga_rb_hdr', 'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%');
  const readingLike = dq(
    'uga_rb_reading_like',
    '%READING LEVEL. Write feedback the student can read%'
  );

  const rollbackInstr = (expr: string) => {
    const tailDq = dq('uga_rb_tail', UNIVERSAL_TAIL);
    const withSixth = `replace(${expr}, ${dq('uga_rb_8th', readingLevelLine('8th'))}, ${dq('uga_rb_6th', readingLevelLine('6th'))})`;
    return `CASE
    WHEN ${withSixth} LIKE ${headerLike}
      AND ${withSixth} LIKE ${readingLike}
      AND strpos(${withSixth}, ${newFmt}) > 0
    THEN CASE
      WHEN strpos(replace(${withSixth}, ${newFmt}, ${oldFmt}), ${tailDq}) > 0
      THEN btrim(substring(replace(${withSixth}, ${newFmt}, ${oldFmt}) from strpos(replace(${withSixth}, ${newFmt}, ${oldFmt}), ${tailDq}) + ${UNIVERSAL_TAIL.length}))
      ELSE replace(${withSixth}, ${newFmt}, ${oldFmt})
    END
    WHEN ${withSixth} LIKE ${headerLike}
      AND strpos(${withSixth}, ${tailDq}) > 0
    THEN btrim(substring(${withSixth} from strpos(${withSixth}, ${tailDq}) + ${UNIVERSAL_TAIL.length}))
    ELSE ${withSixth}
  END`;
  };

  let restoreGalsExpr = rubricGradingInstr('r');
  const galsLegacy = GALS_LEGACY_EMBEDDED_READING_LINES[0];
  restoreGalsExpr = `CASE
    WHEN ${restoreGalsExpr} NOT LIKE ${dq('uga_rb_gals_like', `%${galsLegacy.slice(0, 40)}%`)}
      AND strpos(${restoreGalsExpr}, ${dq('uga_rb_gals_heading', 'Grading Assistant instructions\n')}) > 0
    THEN replace(
      ${restoreGalsExpr},
      ${dq('uga_rb_gals_heading', 'Grading Assistant instructions\n')},
      ${dq('uga_rb_gals_insert', `Grading Assistant instructions\n${galsLegacy}\n`)}
    )
    ELSE ${restoreGalsExpr}
  END`;

  return `SET lock_timeout = '5s';

-- Roll back universal-block migration when the row still matches the forward patterns.

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${restoreGalsExpr}),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'gals-claims'
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> '';

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(${rollbackInstr(rubricGradingInstr('r'))}),
    true
  ),
  "updatedAt" = NOW()
WHERE ${libraryRubricWhere('r')}
  AND btrim(coalesce(${rubricGradingInstr('r')}, '')) <> '';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(${rollbackInstr(assignmentGradingInstr('at'))}),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN (${assignmentKindsList()})
  AND btrim(coalesce(${assignmentGradingInstr('at')}, '')) <> '';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'gradingInstructions')
    || jsonb_build_object('instructionsPreset', 'legacy_thesis_driven_essay'),
  "updatedAt" = NOW()
WHERE at."kind" = 'thesis_driven_essay'
  AND ${assignmentGradingInstr('at')} = ${dq('uga_rb_thesis_exact', THESIS_PRESET_UNIFIED)};

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'gradingInstructions')
    || jsonb_build_object('instructionsPreset', 'legacy_thesis_driven_essay'),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND ${assignmentGradingInstr('at')} = ${dq('uga_rb_five_pe_exact', FIVE_PE_PRESET_UNIFIED)};
`;
}

mkdirSync(MIGRATION_DIR, { recursive: true });
writeFileSync(join(MIGRATION_DIR, 'migration.sql'), buildMigrationSql(), 'utf8');
writeFileSync(join(MIGRATION_DIR, 'rollback.sql'), buildRollbackSql(), 'utf8');
console.log(`Wrote ${MIGRATION_DIR}`);