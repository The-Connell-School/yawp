import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const UNIVERSAL_GRADING_ASSISTANT_HEADER =
  'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)';
const UNIVERSAL_READING_LEVEL_SECTION =
  'READING LEVEL. Write feedback the student can read on their own.';
const rollbackSql = readFileSync(join(import.meta.dir, 'rollback.sql'), 'utf8');

function statementFor(source: string, name: string): string {
  const start = source.indexOf(`-- ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const next = source.indexOf('\n\n-- ', start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

describe('universal Grading Assistant block migration', () => {
  test('never inserts or deletes rows', () => {
    expect(sql).not.toMatch(/INSERT INTO|DELETE FROM/i);
  });

  test('touches scoped rubrics and assignment kinds with replace/CASE, not blind assignment', () => {
    expect(sql).toContain(`'class-starter-engagement'`);
    expect(sql).toContain(`'short-response'`);
    expect(sql).toContain(`'c-e-r'`);
    expect(sql).toContain(`'gals-claims'`);
    expect(sql).toContain(`'five_paragraph_essay'`);
    expect(sql).toContain(`'act_writing'`);
    expect(sql).toContain('UNIVERSAL GRADING ASSISTANT INSTRUCTIONS');
    expect(sql).toContain(UNIVERSAL_READING_LEVEL_SECTION);
    expect(sql).not.toMatch(
      /"gradingInstructions"\s*=\s*\$[a-z]+\$UNIVERSAL GRADING ASSISTANT/
    );
  });

  test('upgrades older universal blocks missing READING LEVEL via replace()', () => {
    const rubricUpgrade = statementFor(sql, 'rubric-partial-upgrade');
    expect(rubricUpgrade).toContain('replace(');
    expect(rubricUpgrade).toContain('READING LEVEL. Write feedback the student can read');
    expect(rubricUpgrade).toContain('FORMAT. Write feedback to the student in plain text');
  });

  test('rolls back prepend and READING LEVEL insert patterns only', () => {
    expect(rollbackSql).toContain('substring(');
    expect(rollbackSql).toContain('replace(');
    expect(rollbackSql).toContain(UNIVERSAL_GRADING_ASSISTANT_HEADER);
    expect(rollbackSql).toContain(UNIVERSAL_READING_LEVEL_SECTION);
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

  test('limits rubric updates to canonical library names only', () => {
    const rubricUpgrade = statementFor(sql, 'rubric-partial-upgrade');
    expect(rubricUpgrade).not.toContain('archivedAt');
    expect(rubricUpgrade).toMatch(/class-starter-engagement.*short-response.*c-e-r.*gals-claims/s);
    expect(sql).toMatch(/canonical Rubric\.name/i);
  });

  test('rollback restores preset rows and GALS embedded reading', () => {
    expect(rollbackSql).toContain('legacy_thesis_driven_essay');
    expect(rollbackSql).toContain('3rd to 5th');
    expect(rollbackSql).toContain('an 8th grade reading level');
  });
});