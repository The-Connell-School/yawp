import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assignmentModuleInstructionButtons from '../fixtures/prod-fidelity/assignment-module-instruction-buttons.json';
import assignmentModuleInstructions from '../fixtures/prod-fidelity/assignment-module-instructions.json';
import assignmentModules from '../fixtures/prod-fidelity/assignment-modules.json';
import assignmentTypes from '../fixtures/prod-fidelity/assignment-types.json';
import {
  AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID,
  AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_SYNTHESIS_STEP_ROWS,
  AP_LANG_SYNTHESIS_TYPE_ROW,
  buildApLangSynthesisFixtureRows,
  buildApLangSynthesisMigrationSql,
  buildApLangSynthesisRollbackSql,
} from './ap-lang-synthesis-assignment-type-data';

const migrationDir = join(
  import.meta.dir,
  '..',
  'migrations',
  '20261210200100_ap_lang_synthesis_assignment_type'
);
const migrationSql = readFileSync(join(migrationDir, 'migration.sql'), 'utf8');
const rollbackSql = readFileSync(join(migrationDir, 'rollback.sql'), 'utf8');

const allText = [
  AP_LANG_SYNTHESIS_TYPE_ROW.description,
  AP_LANG_SYNTHESIS_TYPE_ROW.tutorInstructions,
  ...AP_LANG_SYNTHESIS_STEP_ROWS.flatMap((s) => [
    s.module.description,
    s.instruction.prompt,
    s.instruction.tutorInstructions,
  ]),
].join('\n');

describe('AP Lang: Synthesis Essay type', () => {
  test('has the seven steps Brian approved, in order', () => {
    expect(AP_LANG_SYNTHESIS_STEP_ROWS.map((s) => s.module.title)).toEqual([
      'Read the Sources',
      'Claim and Line of Reasoning',
      'Introduction',
      'Body Paragraphs',
      'Counterpoint (optional)',
      'Conclusion',
      'Score my Essay',
    ]);
  });

  test('every step has the standard feedback button and the chat button', () => {
    for (const step of AP_LANG_SYNTHESIS_STEP_ROWS) {
      expect(step.button.label).toBe('Give me feedback!');
      expect(step.button.action).toBe('response');
      expect(step.instruction.showChatButton).toBe(true);
    }
  });

  test('only the last step has no Next button', () => {
    expect(
      AP_LANG_SYNTHESIS_STEP_ROWS.map((s) => s.instruction.showNextButton)
    ).toEqual([true, true, true, true, true, true, false]);
  });

  test('the General Tutor Instructions are the Universal block, then the Synthesis layer', () => {
    const text = AP_LANG_SYNTHESIS_TYPE_ROW.tutorInstructions;
    expect(text.startsWith('**WHO YOU ARE.**')).toBe(true);
    expect(text).toContain('THIS ASSIGNMENT: AP LANG SYNTHESIS ESSAY.');
    expect(text.indexOf('**WHO YOU ARE.**')).toBeLessThan(
      text.indexOf('THIS ASSIGNMENT: AP LANG SYNTHESIS ESSAY.')
    );
  });

  test('the Tutor knows the sources are in the column beside the document', () => {
    expect(AP_LANG_SYNTHESIS_TYPE_ROW.tutorInstructions).toContain(
      'column beside their document'
    );
    expect(AP_LANG_SYNTHESIS_TYPE_ROW.tutorInstructions).not.toContain(
      "The student's sources are in the assignment."
    );
  });

  test('has no score-frequency lines and no em dashes (Brian, Dec 10)', () => {
    expect(allText).not.toMatch(/6 is (rare|possible)/i);
    expect(allText).not.toMatch(/rarely (earn|get|give)/i);
    expect(allText).not.toContain('—');
  });

  test('ids are 25 characters and unique', () => {
    const ids = [
      AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID,
      ...AP_LANG_SYNTHESIS_STEP_ROWS.flatMap((s) => [
        s.module.id,
        s.instruction.id,
        s.button.id,
      ]),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toHaveLength(25);
  });
});

describe('the AP Lang Synthesis migration', () => {
  test('is exactly what the data file generates', () => {
    expect(migrationSql).toBe(buildApLangSynthesisMigrationSql());
    expect(rollbackSql).toBe(buildApLangSynthesisRollbackSql());
  });

  test('is create-only and grants the type to no school', () => {
    expect(migrationSql).not.toMatch(/UPDATE |DELETE FROM|ON CONFLICT .* DO UPDATE/);
    expect(migrationSql).not.toContain('OrganizationAssignmentType');
    expect(migrationSql).toContain(
      `WHERE "kind" = $aplang$${AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND}$aplang$`
    );
    expect(migrationSql.match(/INSERT INTO "AssignmentModule" /g)).toHaveLength(7);
    expect(
      migrationSql.match(/INSERT INTO "AssignmentModuleInstruction" /g)
    ).toHaveLength(7);
    expect(
      migrationSql.match(/INSERT INTO "AssignmentModuleInstructionButton" /g)
    ).toHaveLength(7);
  });

  test('rollback removes only its own rows, and keeps the type if assignments use it', () => {
    expect(rollbackSql).toContain(`"id" = '${AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID}'`);
    expect(rollbackSql).toContain('NOT EXISTS (SELECT 1 FROM "Assignment"');
    expect(rollbackSql).not.toMatch(/DELETE FROM "(Assignment|Document|Submission)"/);
  });
});

describe('the AP Lang Synthesis prod-fidelity fixture', () => {
  const rows = buildApLangSynthesisFixtureRows();

  test('carries the type, ownerless so seeded databases grant it to every school', () => {
    const type = (assignmentTypes as Array<Record<string, unknown>>).find(
      (row) => row.id === AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID
    );
    expect(type).toEqual(rows.assignmentType);
    expect(type!.ownerOrgId).toBeNull();
    expect(type!.rubricJson).toBeNull();
  });

  test('carries every module, instruction, and button', () => {
    for (const m of rows.modules) {
      expect(assignmentModules).toContainEqual(m as never);
    }
    for (const i of rows.instructions) {
      expect(assignmentModuleInstructions).toContainEqual(i as never);
    }
    for (const b of rows.buttons) {
      expect(assignmentModuleInstructionButtons).toContainEqual(b as never);
    }
  });
});
