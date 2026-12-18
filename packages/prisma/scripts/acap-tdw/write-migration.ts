/**
 * Writes the ACAP TDW migration, its rollback, and the prod-fidelity fixture
 * rows from packages/prisma/scripts/acap-tdw/. Run after editing the text:
 *   bun run --cwd packages/prisma write-acap-tdw-migration
 * The fixture JSON is rewritten in its existing format (2-space indent,
 * non-ASCII escaped), replacing only the ACAP rows.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACAP_TDW_MIGRATION, ACAP_TDW_SEEDS } from './assignment-types';
import { acapTdwFixtureRows, acapTdwMigrationSql, acapTdwRefreshSql, acapTdwRollbackSql } from './seed';

const prismaRoot = join(import.meta.dir, '..', '..');
const migrationDir = join(prismaRoot, 'migrations', ACAP_TDW_MIGRATION);
const fixtureDir = join(prismaRoot, 'fixtures', 'prod-fidelity');

mkdirSync(migrationDir, { recursive: true });
writeFileSync(join(migrationDir, 'migration.sql'), acapTdwMigrationSql(ACAP_TDW_SEEDS));
writeFileSync(join(migrationDir, 'rollback.sql'), acapTdwRollbackSql(ACAP_TDW_SEEDS));

export function serializeFixture(rows: unknown): string {
  return `${JSON.stringify(rows, null, 2).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  )}\n`;
}

const rows = acapTdwFixtureRows(ACAP_TDW_SEEDS);
const files: Array<[string, keyof typeof rows, string]> = [
  ['assignment-types.json', 'assignmentTypes', 'assignmentTypes'],
  ['assignment-modules.json', 'assignmentModules', 'assignmentModules'],
  ['assignment-module-instructions.json', 'assignmentModuleInstructions', 'assignmentModuleInstructions'],
  ['assignment-module-instruction-buttons.json', 'assignmentModuleInstructionButtons', 'assignmentModuleInstructionButtons'],
];
const manifestPath = join(fixtureDir, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
for (const [file, key, countKey] of files) {
  const path = join(fixtureDir, file);
  const existing = JSON.parse(readFileSync(path, 'utf8')) as Array<{ id: string }>;
  const ours = rows[key] as Array<{ id: string }>;
  const ourIds = new Set(ours.map((row) => row.id));
  const next = [...existing.filter((row) => !ourIds.has(row.id)), ...ours];
  writeFileSync(path, serializeFixture(next));
  manifest.counts[countKey] = next.length;
}
writeFileSync(manifestPath, serializeFixture(manifest));
console.log(`Wrote ${ACAP_TDW_MIGRATION} and the prod-fidelity fixtures.`);

// --refresh: also write a new preview-only migration that updates an existing
// preview database (see acapTdwRefreshSql). Delete these before merge.
if (process.argv.includes('--refresh')) {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const refreshName = `${stamp}_acap_tdw_preview_refresh`;
  const refreshDir = join(prismaRoot, 'migrations', refreshName);
  mkdirSync(refreshDir, { recursive: true });
  writeFileSync(join(refreshDir, 'migration.sql'), acapTdwRefreshSql(ACAP_TDW_SEEDS));
  console.log(`Wrote preview refresh ${refreshName} (delete before merge).`);
}
