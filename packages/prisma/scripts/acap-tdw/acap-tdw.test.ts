import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACAP_TDW_MIGRATION, ACAP_TDW_SEEDS, ACAP_TDW_TYPES } from './assignment-types';
import { ACAP_TDW_BUTTON_LABEL, acapTdwFixtureRows, acapTdwMigrationSql, acapTdwRollbackSql, buildAcapTdwTypeRows } from './seed';
import { ACAP_TDW_UNIVERSAL_TUTOR_BLOCK } from './universal-tutor';

const prismaRoot = join(import.meta.dir, '..', '..');
const read = (...parts: string[]) => readFileSync(join(prismaRoot, ...parts), 'utf8');
const fixture = (name: string) =>
  JSON.parse(read('fixtures', 'prod-fidelity', name)) as Array<Record<string, unknown>>;

describe('ACAP TDW types', () => {
  test('ten types: five scaffolded and five one-sitting practice tests, unique kinds and ids', () => {
    expect(ACAP_TDW_TYPES).toHaveLength(10);
    expect(ACAP_TDW_TYPES.filter((t) => t.practiceTest)).toHaveLength(5);
    expect(new Set(ACAP_TDW_TYPES.map((t) => t.kind)).size).toBe(10);
    expect(new Set(ACAP_TDW_TYPES.map((t) => t.id)).size).toBe(10);
    for (const t of ACAP_TDW_TYPES) expect(t.id).toHaveLength(25);
    expect(ACAP_TDW_TYPES.map((t) => t.title)).toEqual([
      'ACAP TDW: Argument, Grade 6',
      'ACAP TDW: Argument, Grade 7',
      'ACAP TDW: Argument, Grade 8',
      'ACAP TDW: Informative',
      'ACAP TDW: Narrative',
      'ACAP Practice Test: Argument, Grade 6',
      'ACAP Practice Test: Argument, Grade 7',
      'ACAP Practice Test: Argument, Grade 8',
      'ACAP Practice Test: Informative',
      'ACAP Practice Test: Narrative',
    ]);
  });

  test('every module, step, and button id is unique and 25 characters', () => {
    const ids = ACAP_TDW_SEEDS.flatMap((seed) => {
      const rows = buildAcapTdwTypeRows(seed);
      return rows.modules.flatMap((m) => [
        m.module.id,
        ...m.instructions.flatMap((s) => [s.instruction.id, s.button.id]),
      ]);
    });
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toHaveLength(25);
  });

  test('Tutor instructions are Part 1 then Part 1B (then Part A for practice tests), in one box', () => {
    for (const t of ACAP_TDW_TYPES) {
      expect(t.seed.tutorInstructions.startsWith(ACAP_TDW_UNIVERSAL_TUTOR_BLOCK)).toBe(true);
      expect(t.seed.tutorInstructions).toContain(t.pack.layer);
      expect(t.seed.tutorInstructions.includes('PRACTICE TEST: ONE SITTING')).toBe(t.practiceTest);
    }
  });

  test('grade 6 argument has no Other Side module; grades 7 and 8 do', () => {
    const titles = (kind: string) =>
      ACAP_TDW_TYPES.find((t) => t.kind === kind)!.seed.modules.map((m) => m.title);
    expect(titles('acap_tdw_argument_g6')).not.toContain('The Other Side');
    expect(titles('acap_tdw_argument_g7')).toContain('The Other Side');
    expect(titles('acap_tdw_argument_g8')).toContain('The Other Side');
  });

  test('only the Welcome step has the chat button off; every step has the feedback button', () => {
    for (const seed of ACAP_TDW_SEEDS) {
      for (const m of buildAcapTdwTypeRows(seed).modules) {
        for (const s of m.instructions) {
          expect(s.instruction.showChatButton).toBe(s.instruction.title !== 'Welcome');
          expect(s.button.label).toBe(ACAP_TDW_BUTTON_LABEL);
        }
      }
    }
  });

  test('every module carries its register line; the last scaffolded module is POLISHED', () => {
    for (const t of ACAP_TDW_TYPES) {
      for (const m of t.seed.modules) expect(m.tutorInstructions).toMatch(/^REGISTER MODE FOR THIS MODULE: (DRAFTING|POLISHED)/);
      expect(t.seed.modules.at(-1)!.tutorInstructions).toContain('POLISHED');
    }
  });

  test('narrative practice test uses the narrative welcome', () => {
    const narrative = ACAP_TDW_TYPES.find((t) => t.kind === 'acap_practice_narrative')!;
    expect(narrative.seed.modules[0]!.steps[0]!.prompt).toContain('whole story');
    expect(narrative.seed.description).toContain('narrative essay');
  });

  test('no em dashes and no "you\'ve got" in student-facing or Tutor text (house style)', () => {
    const text = JSON.stringify(ACAP_TDW_SEEDS);
    expect(text).not.toContain('\u2014');
    expect(text.toLowerCase()).not.toContain("you've got");
  });

  test('the migration and rollback are generated from this code (run write-acap-tdw-migration)', () => {
    expect(read('migrations', ACAP_TDW_MIGRATION, 'migration.sql')).toBe(acapTdwMigrationSql(ACAP_TDW_SEEDS));
    expect(read('migrations', ACAP_TDW_MIGRATION, 'rollback.sql')).toBe(acapTdwRollbackSql(ACAP_TDW_SEEDS));
  });

  test('the prod-fidelity fixtures carry the same rows, so previews and local dev get the types', () => {
    const rows = acapTdwFixtureRows(ACAP_TDW_SEEDS);
    const pick = (name: string, ours: Array<{ id: string }>) => {
      const ids = new Set(ours.map((r) => r.id));
      return fixture(name).filter((r) => ids.has(String(r.id)));
    };
    expect(pick('assignment-types.json', rows.assignmentTypes)).toEqual(rows.assignmentTypes);
    expect(pick('assignment-modules.json', rows.assignmentModules)).toEqual(rows.assignmentModules);
    expect(pick('assignment-module-instructions.json', rows.assignmentModuleInstructions)).toEqual(rows.assignmentModuleInstructions);
    expect(pick('assignment-module-instruction-buttons.json', rows.assignmentModuleInstructionButtons)).toEqual(rows.assignmentModuleInstructionButtons);
  });
});
