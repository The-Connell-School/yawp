import { describe, expect, test } from 'bun:test';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { composeGradingAssistantInstructions } from '../../../../services/web-app/app/domain/grading/universal-grading-assistant-block';
import {
  ACT_NEW_READING_LINE,
  GALS_NEW_READING_LINE,
  GALS_OLD_READING_LINE,
  RL_ACT_GALS_BACKUP_TABLE,
} from '../../../../services/web-app/app/domain/grading/reading-level-act-gals-migration.transforms';

const MIGRATION_DIR = import.meta.dir;
const PRISMA_DIR = join(MIGRATION_DIR, '..', '..');
const ROOT = join(PRISMA_DIR, '..', '..');
const MIGRATION_SQL = join(MIGRATION_DIR, 'migration.sql');
const ROLLBACK_SQL = join(MIGRATION_DIR, 'rollback.sql');
const RL_MIGRATION_NAME = '20261215180000_reading_level_act_gals';

const DB_BASE =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/postgres';
const DB_NAME = `yawp_rl_act_gals_${Date.now()}`;
const DB = (() => {
  const u = new URL(DB_BASE);
  u.pathname = `/${DB_NAME}`;
  return u.toString();
})();
const ADMIN_DB = (() => {
  const u = new URL(DB_BASE);
  u.pathname = '/postgres';
  return u.toString();
})();
const PATH_WITH_ROOT_BIN = `${join(ROOT, 'node_modules', '.bin')}:${process.env.PATH || ''}`;
const NODE_PATH_WITH_ROOT = `${join(ROOT, 'node_modules')}${process.env.NODE_PATH ? `:${process.env.NODE_PATH}` : ''}`;

function run(
  cmd: string,
  args: string[],
  cwd?: string,
  env?: Record<string, string>
) {
  return spawnSync(cmd, args, {
    cwd: cwd || ROOT,
    env: { ...process.env, DATABASE_URL: DB, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180000,
  });
}

function adminPsql(sql: string) {
  const res = run('psql', ['-v', 'ON_ERROR_STOP=1', ADMIN_DB, '-c', sql]);
  if (res.status !== 0) {
    throw new Error(`admin psql failed: ${res.stderr}\n${res.stdout}`);
  }
}

function psql(sql: string) {
  const res = run('psql', ['-v', 'ON_ERROR_STOP=1', DB, '-c', sql]);
  if (res.status !== 0) {
    throw new Error(`psql failed: ${res.stderr}\n${res.stdout}`);
  }
}

function psqlFile(path: string) {
  const res = run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', path, DB]);
  if (res.status !== 0) {
    throw new Error(`psql file failed: ${res.stderr}\n${res.stdout}`);
  }
}

function jsonRows<T>(sql: string): T[] {
  const res = run('psql', ['-t', '-A', DB, '-c', sql]);
  if (res.status !== 0) throw new Error(res.stderr);
  const lines = res.stdout.trim().split('\n').filter(Boolean);
  return lines.map((line) => JSON.parse(line) as T);
}

function setupWithoutRlMigration() {
  const dir = mkdtempSync(join(tmpdir(), 'yawp-prisma-rl-'));
  cpSync(PRISMA_DIR, dir, { recursive: true });
  rmSync(join(dir, 'migrations', RL_MIGRATION_NAME), { recursive: true, force: true });
  return dir;
}

function prismaDeploy(cwd: string) {
  const res = run('bun', ['run', 'prisma', 'migrate', 'deploy'], cwd, {
    PATH: PATH_WITH_ROOT_BIN,
    NODE_PATH: NODE_PATH_WITH_ROOT,
  });
  if (res.status !== 0) {
    throw new Error(`migrate deploy failed: ${res.stderr}\n${res.stdout}`);
  }
}

function rubricSchema(gradingInstructions: string, name: string) {
  return {
    name,
    title: 'Fixture',
    promptConfig: { gradingInstructions },
    rubric: { categories: [] },
    scoringScale: { type: 'rubric_points', minScore: 0, maxScore: 4, step: 1 },
  };
}

function sqlJson(value: unknown): string {
  return `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;
}

function setRubricInstructions(name: string, gradingInstructions: string) {
  const schema = rubricSchema(gradingInstructions, name);
  psql(
    `UPDATE "Rubric"
     SET "schemaJson" = ${sqlJson(schema)}, "updatedAt" = NOW()
     WHERE "name" = '${name}';`
  );
}

function upsertAssignmentType(
  id: string,
  kind: string,
  title: string,
  config: Record<string, unknown>
) {
  psql(
    `INSERT INTO "AssignmentType" ("id","createdAt","updatedAt","title","kind","position","gradingPromptConfigJson")
     VALUES ('${id}', NOW(), NOW(), '${title.replaceAll("'", "''")}', '${kind}', 1, ${sqlJson(config)})
     ON CONFLICT ("id") DO UPDATE SET
       "title" = EXCLUDED."title",
       "kind" = EXCLUDED."kind",
       "gradingPromptConfigJson" = EXCLUDED."gradingPromptConfigJson",
       "updatedAt" = NOW();`
  );
}

describe('GB-49 reading-level migration (Postgres SQL)', () => {
  test('migrate, idempotent re-run, and rollback restore seeded rows exactly', () => {
    adminPsql(`CREATE DATABASE "${DB_NAME}"`);

    const prismaCopy = setupWithoutRlMigration();
    prismaDeploy(prismaCopy);

    const galsPreMigration = composeGradingAssistantInstructions({
      typeInstructions: 'GALS fixture body.',
      readingLevelGradePhrase: '6th to 7th',
    });
    const actPreMigration = composeGradingAssistantInstructions({
      typeInstructions: 'ACT fixture scoring body.',
      readingLevelGradePhrase: null,
    });
    const actTitledPreMigration = composeGradingAssistantInstructions({
      typeInstructions: 'ACT titled row body.',
      readingLevelGradePhrase: null,
    });

    setRubricInstructions('gals-claims', galsPreMigration);
    upsertAssignmentType('rl-gals-at', 'gals_claims', 'GALS Claims fixture', {
      gradingInstructions: galsPreMigration,
    });
    upsertAssignmentType('rl-act-at', 'act_writing', 'ACT Writing Section', {
      gradingInstructions: actPreMigration,
    });
    upsertAssignmentType('rl-act-title-at', 'legacy_essay', 'ACT Writing practice', {
      gradingInstructions: actTitledPreMigration,
    });

    type RowSnap = { id: string; schemaJson?: unknown; gradingPromptConfigJson?: unknown };
    const seedRubrics = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'schemaJson', "schemaJson") FROM "Rubric" WHERE name = 'gals-claims';`
    );
    const seedTypes = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'gradingPromptConfigJson', "gradingPromptConfigJson")
       FROM "AssignmentType" WHERE id IN ('rl-gals-at', 'rl-act-at', 'rl-act-title-at') ORDER BY id;`
    );

    const hashAfter = (table: 'Rubric' | 'AssignmentType', ids: string[]) => {
      const idList = ids.map((id) => `'${id}'`).join(',');
      const col = table === 'Rubric' ? '"schemaJson"' : '"gradingPromptConfigJson"';
      const res = run('psql', [
        '-t',
        '-A',
        DB,
        '-c',
        `SELECT md5(string_agg((${col})::text, '' ORDER BY id)) FROM "${table}" WHERE id IN (${idList});`,
      ]);
      return res.stdout.trim();
    };

    psqlFile(MIGRATION_SQL);

    const galsRubricAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "schemaJson"#>>'{promptConfig,gradingInstructions}') FROM "Rubric" WHERE name='gals-claims';`
    )[0].grading;
    expect(galsRubricAfter).toContain(GALS_NEW_READING_LINE);
    expect(galsRubricAfter).not.toContain(GALS_OLD_READING_LINE);

    const galsTypeAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "gradingPromptConfigJson"#>>'{gradingInstructions}') FROM "AssignmentType" WHERE id='rl-gals-at';`
    )[0].grading;
    expect(galsTypeAfter).toContain(GALS_NEW_READING_LINE);

    for (const rowId of ['rl-act-at', 'rl-act-title-at']) {
      const grading = jsonRows<{ grading: string }>(
        `SELECT json_build_object('grading', "gradingPromptConfigJson"#>>'{gradingInstructions}') FROM "AssignmentType" WHERE id='${rowId}';`
      )[0].grading;
      expect(grading).toContain(ACT_NEW_READING_LINE);
      expect(grading.indexOf(ACT_NEW_READING_LINE)).toBeGreaterThan(0);
    }

    const rubricIds = seedRubrics.map((r) => r.id);
    const typeIds = seedTypes.map((r) => r.id);
    const hashRubPost = hashAfter('Rubric', rubricIds);
    const hashTypePost = hashAfter('AssignmentType', typeIds);

    psqlFile(MIGRATION_SQL);
    expect(hashAfter('Rubric', rubricIds)).toBe(hashRubPost);
    expect(hashAfter('AssignmentType', typeIds)).toBe(hashTypePost);

    psqlFile(ROLLBACK_SQL);

    const rubricsRestored = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'schemaJson', "schemaJson") FROM "Rubric" WHERE name = 'gals-claims';`
    );
    const typesRestored = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'gradingPromptConfigJson', "gradingPromptConfigJson")
       FROM "AssignmentType" WHERE id IN ('rl-gals-at', 'rl-act-at', 'rl-act-title-at') ORDER BY id;`
    );

    expect(rubricsRestored).toEqual(seedRubrics);
    expect(typesRestored).toEqual(seedTypes);

    const backupGone = run('psql', [
      '-t',
      '-A',
      DB,
      '-c',
      `SELECT to_regclass('public."${RL_ACT_GALS_BACKUP_TABLE}"');`,
    ]).stdout.trim();
    expect(backupGone).toBe('');
  }, { timeout: 120000 });
});