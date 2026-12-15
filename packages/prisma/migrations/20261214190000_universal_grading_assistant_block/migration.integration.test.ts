import { describe, expect, test } from 'bun:test';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  GALS_LEGACY_EMBEDDED_READING_LINES,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK_LEGACY_PARTIAL,
  UNIVERSAL_GRADING_ASSISTANT_HEADER,
} from '../../../../services/web-app/app/domain/grading/universal-grading-assistant-block';

const MIGRATION_DIR = import.meta.dir;
const PRISMA_DIR = join(MIGRATION_DIR, '..', '..');
const ROOT = join(PRISMA_DIR, '..', '..');
const MIGRATION_SQL = join(MIGRATION_DIR, 'migration.sql');
const ROLLBACK_SQL = join(MIGRATION_DIR, 'rollback.sql');
const UGA_MIGRATION_NAME = '20261214190000_universal_grading_assistant_block';

const DB_BASE =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/postgres';
const DB_NAME = `yawp_uga_block_${Date.now()}`;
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

const RUBRIC_NAMES = {
  plainCer: 'c-e-r',
  shortLegacy: 'short-response',
  gals: 'gals-claims',
} as const;

const ASSIGNMENT_KINDS = {
  exitLegacy: 'exit_ticket',
  fivePreset: 'five_paragraph_essay',
  thesisPreset: 'thesis_driven_essay',
  act: 'act_writing',
} as const;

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

function setupWithoutUgaMigration() {
  const dir = mkdtempSync(join(tmpdir(), 'yawp-prisma-uga-'));
  cpSync(PRISMA_DIR, dir, { recursive: true });
  rmSync(join(dir, 'migrations', UGA_MIGRATION_NAME), { recursive: true, force: true });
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

function rubricSchema(gradingInstructions: string) {
  return {
    name: 'unused',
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
  const schema = rubricSchema(gradingInstructions);
  schema.name = name;
  psql(
    `UPDATE "Rubric"
     SET "schemaJson" = ${sqlJson(schema)}, "updatedAt" = NOW()
     WHERE "name" = '${name}';`
  );
}

function setAssignmentPromptConfig(kind: string, config: Record<string, unknown>) {
  const existing = jsonRows<{ id: string | null }>(
    `SELECT json_build_object('id', id) FROM "AssignmentType" WHERE kind = '${kind}' LIMIT 1;`
  );
  if (existing[0]?.id) {
    psql(
      `UPDATE "AssignmentType"
       SET "gradingPromptConfigJson" = ${sqlJson(config)}, "updatedAt" = NOW()
       WHERE kind = '${kind}';`
    );
    return;
  }
  const id = `uga-at-${kind.replaceAll('_', '-')}`;
  psql(
    `INSERT INTO "AssignmentType" ("id","createdAt","updatedAt","title","kind","position","gradingPromptConfigJson")
     VALUES ('${id}', NOW(), NOW(), '${kind} fixture', '${kind}', 1, ${sqlJson(config)});`
  );
}

describe('universal GA block migration (Postgres SQL)', () => {
  test('migrate, idempotent re-run, and rollback restore seeded rows exactly', () => {
    adminPsql(`CREATE DATABASE "${DB_NAME}"`);

    const prismaCopy = setupWithoutUgaMigration();
    prismaDeploy(prismaCopy);

    const legacyTail = 'Score short answers on evidence and clarity.';
    const shortLegacyInstr = `${UNIVERSAL_GRADING_ASSISTANT_BLOCK_LEGACY_PARTIAL}\n\n${legacyTail}`;
    const exitLegacyInstr = `${UNIVERSAL_GRADING_ASSISTANT_BLOCK_LEGACY_PARTIAL}\n\nExit ticket reflection guidance.`;
    const plainCer = `Claim-Evidence-Reasoning body without a universal header.\n\n${GALS_LEGACY_EMBEDDED_READING_LINES[1]}`;
    const galsBody = `Grading Assistant instructions\n${GALS_LEGACY_EMBEDDED_READING_LINES[0]}\n\nBand rubric text.`;
    const actInstr = 'ACT holistic scoring notes without universal header.';

    setRubricInstructions(RUBRIC_NAMES.plainCer, plainCer);
    setRubricInstructions(RUBRIC_NAMES.shortLegacy, shortLegacyInstr);
    setRubricInstructions(RUBRIC_NAMES.gals, galsBody);

    setAssignmentPromptConfig(ASSIGNMENT_KINDS.exitLegacy, {
      gradingInstructions: exitLegacyInstr,
    });
    setAssignmentPromptConfig(ASSIGNMENT_KINDS.fivePreset, {
      instructionsPreset: 'legacy_thesis_driven_essay',
    });
    setAssignmentPromptConfig(ASSIGNMENT_KINDS.thesisPreset, {
      instructionsPreset: 'legacy_thesis_driven_essay',
    });
    setAssignmentPromptConfig(ASSIGNMENT_KINDS.act, { gradingInstructions: actInstr });

    const rubricNameList = Object.values(RUBRIC_NAMES)
      .map((name) => `'${name}'`)
      .join(',');
    const kindList = Object.values(ASSIGNMENT_KINDS)
      .map((kind) => `'${kind}'`)
      .join(',');

    type RowSnap = { id: string; schemaJson?: unknown; gradingPromptConfigJson?: unknown };
    const seedRubrics = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'schemaJson', "schemaJson") FROM "Rubric" WHERE name IN (${rubricNameList}) ORDER BY name;`
    );
    const seedTypes = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'gradingPromptConfigJson', "gradingPromptConfigJson") FROM "AssignmentType" WHERE kind IN (${kindList}) ORDER BY kind;`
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

    const rubPlainAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "schemaJson"#>>'{promptConfig,gradingInstructions}') FROM "Rubric" WHERE name='${RUBRIC_NAMES.plainCer}';`
    )[0].grading;
    expect(rubPlainAfter.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toBe(true);

    const shortAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "schemaJson"#>>'{promptConfig,gradingInstructions}') FROM "Rubric" WHERE name='${RUBRIC_NAMES.shortLegacy}';`
    )[0].grading;
    expect(shortAfter).toContain('Start at about a 9th grade reading level');
    expect(shortAfter).toContain(legacyTail);

    const galsAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "schemaJson"#>>'{promptConfig,gradingInstructions}') FROM "Rubric" WHERE name='${RUBRIC_NAMES.gals}';`
    )[0].grading;
    expect(galsAfter).not.toContain('3rd to 5th');
    expect(galsAfter).toContain('6th to 7th grade reading level');

    const presetAfter = jsonRows<{ preset: string | null; grading: string }>(
      `SELECT json_build_object(
          'preset', "gradingPromptConfigJson"#>>'{instructionsPreset}',
          'grading', "gradingPromptConfigJson"#>>'{gradingInstructions}'
        ) FROM "AssignmentType" WHERE kind IN ('${ASSIGNMENT_KINDS.fivePreset}', '${ASSIGNMENT_KINDS.thesisPreset}') ORDER BY kind;`
    );
    expect(presetAfter.every((row) => row.preset === null)).toBe(true);
    expect(presetAfter.every((row) => row.grading.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER))).toBe(
      true
    );

    const actAfter = jsonRows<{ grading: string }>(
      `SELECT json_build_object('grading', "gradingPromptConfigJson"#>>'{gradingInstructions}') FROM "AssignmentType" WHERE kind='${ASSIGNMENT_KINDS.act}';`
    )[0].grading;
    expect(actAfter.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toBe(true);

    const rubricIds = seedRubrics.map((r) => r.id);
    const typeIds = seedTypes.map((r) => r.id);
    const hashRubPost = hashAfter('Rubric', rubricIds);
    const hashTypePost = hashAfter('AssignmentType', typeIds);

    psqlFile(MIGRATION_SQL);
    expect(hashAfter('Rubric', rubricIds)).toBe(hashRubPost);
    expect(hashAfter('AssignmentType', typeIds)).toBe(hashTypePost);

    psqlFile(ROLLBACK_SQL);

    const rubricsRestored = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'schemaJson', "schemaJson") FROM "Rubric" WHERE name IN (${rubricNameList}) ORDER BY name;`
    );
    const typesRestored = jsonRows<RowSnap>(
      `SELECT json_build_object('id', id, 'gradingPromptConfigJson', "gradingPromptConfigJson") FROM "AssignmentType" WHERE kind IN (${kindList}) ORDER BY kind;`
    );

    expect(rubricsRestored).toEqual(seedRubrics);
    expect(typesRestored).toEqual(seedTypes);

    const backupGone = run('psql', [
      '-t',
      '-A',
      DB,
      '-c',
      `SELECT to_regclass('public."_uga_block_backup_20261214"');`,
    ]).stdout.trim();
    expect(backupGone).toBe('');
  }, { timeout: 120000 });
});