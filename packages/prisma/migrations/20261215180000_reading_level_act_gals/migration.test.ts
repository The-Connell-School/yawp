import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const rollbackSql = readFileSync(join(import.meta.dir, 'rollback.sql'), 'utf8');
const BACKUP_TABLE = '_rl_act_gals_backup_20261215';

function statementFor(source: string, name: string): string {
  const start = source.indexOf(`-- ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const next = source.indexOf('\n\n-- ', start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

describe('GB-49 reading-level migration (ACT + GALS)', () => {
  test('snapshots originals to a backup table instead of blind updates', () => {
    expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${BACKUP_TABLE}"`);
    expect(sql).toContain(`INSERT INTO "${BACKUP_TABLE}"`);
    expect(sql).not.toContain('DELETE FROM');
  });

  test('replaces only the GALS 6th–7th line with 3rd–5th on rubric and assignment type', () => {
    const rubric = statementFor(sql, 'rubric-gals-reading-level-3rd-5th');
    expect(rubric).toContain(`'gals-claims'`);
    expect(rubric).toContain('6th to 7th grade reading level');
    expect(rubric).toContain('3rd to 5th grade reading level');
    const assignment = statementFor(sql, 'assignment-gals-reading-level-3rd-5th');
    expect(assignment).toContain(`"kind" = 'gals_claims'`);
  });

  test('inserts ACT 10th line only after an exact universal block prefix', () => {
    const act = statementFor(sql, 'assignment-act-reading-level-10th');
    expect(act).toContain(`"kind" = 'act_writing'`);
    expect(act).toContain(`~* '^act writing'`);
    expect(act).toContain('left(');
    expect(act).toContain('10th grade reading level');
    expect(act).toContain('%Start at about%');
  });

  test('rollback restores from the backup table and drops it', () => {
    expect(rollbackSql).toContain(`FROM "${BACKUP_TABLE}"`);
    expect(rollbackSql).toContain('"schemaJson" = b."original"');
    expect(rollbackSql).toContain('"gradingPromptConfigJson" = b."original"');
    expect(rollbackSql).toContain(`DROP TABLE IF EXISTS "${BACKUP_TABLE}"`);
  });
});