import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assignmentModuleInstructionButtons from '../fixtures/prod-fidelity/assignment-module-instruction-buttons.json';
import assignmentModuleInstructions from '../fixtures/prod-fidelity/assignment-module-instructions.json';
import assignmentModules from '../fixtures/prod-fidelity/assignment-modules.json';
import assignmentTypes from '../fixtures/prod-fidelity/assignment-types.json';
import { AP_LANG_ARGUMENT_SEED } from './ap-lang-argument-assignment-type-data';
import { AP_LANG_RHETORICAL_ANALYSIS_SEED } from './ap-lang-rhetorical-analysis-assignment-type-data';
import { AP_LANG_SYNTHESIS_TYPE_ROW } from './ap-lang-synthesis-assignment-type-data';
import type { ApLangTypeSeed } from './ap-lang-type-seed';

const cases: Array<{
  seed: ApLangTypeSeed;
  layerHeading: string;
  steps: string[];
  timedMinutes: number;
}> = [
  {
    seed: AP_LANG_RHETORICAL_ANALYSIS_SEED,
    layerHeading: 'THIS ASSIGNMENT: AP LANG RHETORICAL ANALYSIS ESSAY.',
    steps: [
      'Read the Passage',
      'Thesis and Line of Reasoning',
      'Introduction',
      'Body Paragraphs',
      'Conclusion',
      'Score my Essay',
    ],
    timedMinutes: 40,
  },
  {
    seed: AP_LANG_ARGUMENT_SEED,
    layerHeading: 'THIS ASSIGNMENT: AP LANG ARGUMENT ESSAY.',
    steps: [
      'Explore the Prompt',
      'Claim and Line of Reasoning',
      'Introduction',
      'Body Paragraphs',
      'Counterpoint (optional)',
      'Conclusion',
      'Score my Essay',
    ],
    timedMinutes: 40,
  },
];

for (const { seed, layerHeading, steps, timedMinutes } of cases) {
  const { typeRow, stepRows } = seed;
  const migrationDir = join(import.meta.dir, '..', 'migrations', seed.config.migrationName);
  const allText = [
    typeRow.description,
    typeRow.tutorInstructions,
    ...stepRows.flatMap((s) => [
      s.module.description,
      s.instruction.prompt,
      s.instruction.tutorInstructions,
    ]),
  ].join('\n');

  describe(typeRow.title, () => {
    test('has its steps in order, ending with the scoring step', () => {
      expect(stepRows.map((s) => s.module.title)).toEqual(steps);
    });

    test('every step has the standard feedback button and the chat button; only the last has no Next', () => {
      for (const step of stepRows) {
        expect(step.button.label).toBe('Give me feedback!');
        expect(step.instruction.showChatButton).toBe(true);
      }
      expect(stepRows.map((s) => s.instruction.showNextButton)).toEqual(
        steps.map((_, i) => i < steps.length - 1)
      );
    });

    test('uses the same Universal block as Synthesis, then its own layer', () => {
      const universal = AP_LANG_SYNTHESIS_TYPE_ROW.tutorInstructions.split(
        '\n\nTHIS ASSIGNMENT:'
      )[0];
      expect(typeRow.tutorInstructions.startsWith(universal)).toBe(true);
      expect(typeRow.tutorInstructions).toContain(layerHeading);
    });

    test('welcome messages end with the standard feedback line (Brian, Dec 10)', () => {
      for (const step of stepRows) {
        expect(step.instruction.prompt).toContain('"Give me feedback" below.');
        expect(step.instruction.prompt).toMatch(
          /If you're stuck[^.]*, ask a question using the chat\./
        );
      }
    });

    test('says how long the timed exam version takes', () => {
      expect(typeRow.description).toContain(`${timedMinutes} minutes`);
    });

    test('has no score-frequency lines and no em dashes', () => {
      expect(allText).not.toMatch(/6 is (rare|possible)/i);
      expect(allText).not.toMatch(/rarely (earn|get|give)/i);
      expect(allText).not.toContain('—');
    });

    test('ids are 25 characters and unique', () => {
      const ids = [
        typeRow.id,
        ...stepRows.flatMap((s) => [s.module.id, s.instruction.id, s.button.id]),
      ];
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toHaveLength(25);
    });

    test('the migration is exactly what the data file generates, create-only, with no grants', () => {
      const migrationSql = readFileSync(join(migrationDir, 'migration.sql'), 'utf8');
      const rollbackSql = readFileSync(join(migrationDir, 'rollback.sql'), 'utf8');
      expect(migrationSql).toBe(seed.migrationSql());
      expect(rollbackSql).toBe(seed.rollbackSql());
      expect(migrationSql).not.toMatch(/UPDATE |DELETE FROM/);
      expect(migrationSql).not.toContain('OrganizationAssignmentType');
      expect(migrationSql.match(/INSERT INTO "AssignmentModule" /g)).toHaveLength(steps.length);
      expect(rollbackSql).toContain('NOT EXISTS (SELECT 1 FROM "Assignment"');
    });

    test('the prod-fidelity fixture carries every row, ownerless', () => {
      const rows = seed.fixtureRows();
      const type = (assignmentTypes as Array<Record<string, unknown>>).find(
        (row) => row.id === typeRow.id
      );
      expect(type).toEqual(rows.assignmentType);
      for (const m of rows.modules) expect(assignmentModules).toContainEqual(m as never);
      for (const i of rows.instructions)
        expect(assignmentModuleInstructions).toContainEqual(i as never);
      for (const b of rows.buttons)
        expect(assignmentModuleInstructionButtons).toContainEqual(b as never);
    });
  });
}

test('the three AP Lang ids, kinds, and id prefixes never collide', () => {
  const all = [AP_LANG_RHETORICAL_ANALYSIS_SEED, AP_LANG_ARGUMENT_SEED];
  const kinds = [AP_LANG_SYNTHESIS_TYPE_ROW.kind, ...all.map((s) => s.typeRow.kind)];
  const ids = [
    AP_LANG_SYNTHESIS_TYPE_ROW.id,
    ...all.flatMap((s) => [s.typeRow.id, ...s.stepRows.flatMap((r) => [r.module.id, r.instruction.id, r.button.id])]),
  ];
  expect(new Set(kinds).size).toBe(3);
  expect(new Set(ids).size).toBe(ids.length);
});

describe('Score my Essay module ids the web app hides when a teacher turns the step off', () => {
  test('match the last seeded step of each AP Lang type', async () => {
    const { AP_LANG_SCORE_STEP_MODULE_IDS } = await import(
      '../../../services/web-app/app/domain/ap-lang/score-step'
    );
    const { AP_LANG_SYNTHESIS_STEP_ROWS } = await import('./ap-lang-synthesis-assignment-type-data');
    const lastIds = [
      AP_LANG_SYNTHESIS_STEP_ROWS.at(-1)!.module,
      (AP_LANG_RHETORICAL_ANALYSIS_SEED.stepRows as any[]).at(-1).module,
      (AP_LANG_ARGUMENT_SEED.stepRows as any[]).at(-1).module,
    ];
    for (const m of lastIds) {
      expect(m.title).toBe('Score my Essay');
      expect(AP_LANG_SCORE_STEP_MODULE_IDS.has(m.id)).toBe(true);
    }
  });
});
