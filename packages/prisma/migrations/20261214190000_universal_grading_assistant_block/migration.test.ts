import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const rollbackSql = readFileSync(join(import.meta.dir, 'rollback.sql'), 'utf8');
const UNIVERSAL_GRADING_ASSISTANT_HEADER =
  'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)';
const UNIVERSAL_READING_LEVEL_SECTION =
  'READING LEVEL. Write feedback the student can read on their own.';
const BACKUP_TABLE = '_uga_block_backup_20261214';

function statementFor(source: string, name: string): string {
  const start = source.indexOf(`-- ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const next = source.indexOf('\n\n-- ', start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

describe('universal Grading Assistant block migration', () => {
  test('snapshots originals to a backup table instead of mutating unrelated rows', () => {
    expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${BACKUP_TABLE}"`);
    expect(sql).toContain(`INSERT INTO "${BACKUP_TABLE}"`);
    expect(sql).not.toContain('DELETE FROM');
    expect(sql).not.toMatch(/INSERT INTO "Rubric"/i);
    expect(sql).not.toMatch(/INSERT INTO "AssignmentType"/i);
  });

  test('touches scoped rubrics and assignment kinds with replace/CASE, not blind assignment', () => {
    expect(sql).toContain(`'class-starter-engagement'`);
    expect(sql).toContain(`'short-response'`);
    expect(sql).toContain(`'c-e-r'`);
    expect(sql).toContain(`'gals-claims'`);
    expect(sql).toContain(`'five_paragraph_essay'`);
    expect(sql).toContain(`'act_writing'`);
    expect(sql).toContain(UNIVERSAL_GRADING_ASSISTANT_HEADER);
    expect(sql).toContain(UNIVERSAL_READING_LEVEL_SECTION);
  });

  test('upgrades older universal blocks missing READING LEVEL via replace()', () => {
    const rubricUpgrade = statementFor(sql, 'rubric-partial-upgrade');
    expect(rubricUpgrade).toContain('replace(');
    expect(rubricUpgrade).toContain(UNIVERSAL_READING_LEVEL_SECTION);
    expect(rubricUpgrade).toContain(`INSERT INTO "${BACKUP_TABLE}"`);
  });

  test('inserts per-type reading lines only after an exact universal block prefix', () => {
    const shortResponse = statementFor(sql, 'rubric-reading-level-short-response');
    expect(shortResponse).toContain('left(');
    expect(shortResponse).not.toContain('from 4023');
    expect(shortResponse).toContain(UNIVERSAL_GRADING_ASSISTANT_HEADER);
  });

  test('rollback restores from the backup table and drops it', () => {
    expect(rollbackSql).toContain(`FROM "${BACKUP_TABLE}"`);
    expect(rollbackSql).toContain('"schemaJson" = b."original"');
    expect(rollbackSql).toContain('"gradingPromptConfigJson" = b."original"');
    expect(rollbackSql).toContain(`DROP TABLE IF EXISTS "${BACKUP_TABLE}"`);
    expect(rollbackSql).not.toContain('legacy_thesis_driven_essay');
  });

  test('includes five-paragraph 6th to an 8th reading-level replace', () => {
    const fivePe = statementFor(sql, 'five-paragraph-reading-level-replace');
    expect(fivePe).toContain(`"kind" = 'five_paragraph_essay'`);
    expect(fivePe).toContain('6th grade reading level');
    expect(fivePe).toContain('an 8th grade reading level');
  });

  test('converts preset-only thesis and five-paragraph essay rows', () => {
    const thesis = statementFor(sql, 'thesis-preset-to-unified');
    expect(thesis).toContain(`"kind" = 'thesis_driven_essay'`);
    expect(thesis).toContain(`#>>'{instructionsPreset}' = 'legacy_thesis_driven_essay'`);
    expect(thesis).toContain(`- 'instructionsPreset'`);
    const fivePe = statementFor(sql, 'five-paragraph-preset-to-unified');
    expect(fivePe).toContain(`"kind" = 'five_paragraph_essay'`);
  });

  test('strips real GALS legacy embedded reading copy', () => {
    const legacy = statementFor(sql, 'gals-cer-legacy-embedded-reading');
    expect(legacy).toContain('3rd to 5th');
    expect(legacy).toContain('3rd through 5th');
    expect(legacy).toContain(`'gals-claims', 'c-e-r'`);
  });
});