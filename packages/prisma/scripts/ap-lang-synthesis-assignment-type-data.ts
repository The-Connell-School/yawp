/**
 * AP Lang: Synthesis Essay (Brian, Dec 10, 2026): the first of three AP
 * Language and Composition practice types (Synthesis, Rhetorical Analysis,
 * Argument). Built on the ACT pattern: one step per part of the essay, a
 * scoring step at the end, no Revision step.
 *
 * Seeded by code so nobody pastes the Tutor text into admin. The migration
 * `20261210200100_ap_lang_synthesis_assignment_type` is generated from this
 * file (see `buildApLangSynthesisMigrationSql`) and a test keeps the two in
 * step; the prod-fidelity fixture rows come from the same data.
 *
 * The type is created with no owner and no school grants, so production
 * schools see nothing until it is granted to them. Seeded databases (local
 * and PR previews) grant every ownerless fixture type to every organization.
 */
import {
  AP_LANG_SYNTHESIS_DESCRIPTION,
  AP_LANG_SYNTHESIS_LAYER,
  AP_LANG_SYNTHESIS_STEPS,
  AP_LANG_SYNTHESIS_UNIVERSAL_BLOCK,
} from './ap-lang-synthesis-text';

/** Must match AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND in the web app. */
export const AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND = 'ap_lang_synthesis';

export const AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID = 'caplangsynthesis000000000';

export const AP_LANG_SYNTHESIS_TITLE = 'AP Lang: Synthesis Essay';

/** The standard button on every step (Brian, Dec 10). */
export const AP_LANG_SYNTHESIS_BUTTON_LABEL = 'Give me feedback!';

const SEEDED_AT = '2026-12-10T20:00:00.000Z';

function paddedId(prefix: string, n: number) {
  return `${prefix}${String(n).padStart(25 - prefix.length, '0')}`;
}

export const AP_LANG_SYNTHESIS_TYPE_ROW = {
  id: AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID,
  title: AP_LANG_SYNTHESIS_TITLE,
  kind: AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND,
  description: AP_LANG_SYNTHESIS_DESCRIPTION,
  position: 8,
  tutorInstructions: `${AP_LANG_SYNTHESIS_UNIVERSAL_BLOCK}\n\n${AP_LANG_SYNTHESIS_LAYER}`,
} as const;

export type ApLangSynthesisStepRows = {
  module: {
    id: string;
    title: string;
    position: number;
    description: string;
  };
  instruction: {
    id: string;
    title: string;
    position: number;
    prompt: string;
    tutorInstructions: string;
    showChatButton: boolean;
    showNextButton: boolean;
  };
  button: { id: string; position: number; label: string; action: 'response' };
};

/** One module per step, each with one instruction and its feedback button. */
export const AP_LANG_SYNTHESIS_STEP_ROWS: ApLangSynthesisStepRows[] =
  AP_LANG_SYNTHESIS_STEPS.map((step, index) => {
    const n = index + 1;
    const isLast = index === AP_LANG_SYNTHESIS_STEPS.length - 1;
    return {
      module: {
        id: paddedId('caplangsynmod', n),
        title: step.title,
        position: index,
        description: step.description,
      },
      instruction: {
        id: paddedId('caplangsynins', n),
        title: step.title,
        position: 0,
        prompt: step.prompt,
        tutorInstructions: step.tutorInstructions,
        showChatButton: true,
        showNextButton: !isLast,
      },
      button: {
        id: paddedId('caplangsynbtn', n),
        position: 0,
        label: AP_LANG_SYNTHESIS_BUTTON_LABEL,
        action: 'response',
      },
    };
  });

const Q = '$aplang$';

function quote(value: string) {
  if (value.includes(Q)) {
    throw new Error(`AP Lang text must not contain ${Q}`);
  }
  return `${Q}${value}${Q}`;
}

/** The migration SQL, create-only: an existing row is never overwritten. */
export function buildApLangSynthesisMigrationSql(): string {
  const t = AP_LANG_SYNTHESIS_TYPE_ROW;
  const parts: string[] = [
    `SET lock_timeout = '5s';`,
    '',
    `-- AP Lang: Synthesis Essay, seeded by code (Brian, Dec 10, 2026).`,
    `-- GENERATED from packages/prisma/scripts/ap-lang-synthesis-assignment-type-data.ts;`,
    `-- edit that file and regenerate, never this one. Create-only, no owner and no`,
    `-- school grants: production schools see nothing until it is granted to them.`,
    '',
    `-- type`,
    `INSERT INTO "AssignmentType" ("id", "createdAt", "updatedAt", "title", "kind", "description", "position", "tutorInstructions", "ownerOrgId")`,
    `SELECT ${quote(t.id)}, NOW(), NOW(), ${quote(t.title)}, ${quote(t.kind)}, ${quote(t.description)}, ${t.position}, ${quote(t.tutorInstructions)}, NULL`,
    `WHERE NOT EXISTS (SELECT 1 FROM "AssignmentType" WHERE "kind" = ${quote(t.kind)} OR "id" = ${quote(t.id)});`,
  ];
  for (const step of AP_LANG_SYNTHESIS_STEP_ROWS) {
    const { module: m, instruction: i, button: b } = step;
    parts.push(
      '',
      `-- step ${m.position + 1}: ${m.title}`,
      `INSERT INTO "AssignmentModule" ("id", "createdAt", "updatedAt", "title", "position", "description", "assignmentTypeId")`,
      `SELECT ${quote(m.id)}, NOW(), NOW(), ${quote(m.title)}, ${m.position}, ${quote(m.description)}, t."id"`,
      `FROM "AssignmentType" t`,
      `WHERE t."id" = ${quote(t.id)}`,
      `  AND NOT EXISTS (SELECT 1 FROM "AssignmentModule" WHERE "id" = ${quote(m.id)});`,
      '',
      `INSERT INTO "AssignmentModuleInstruction" ("id", "createdAt", "updatedAt", "position", "title", "prompt", "tutorInstructions", "showChatButton", "showNextButton", "assignmentModuleId")`,
      `SELECT ${quote(i.id)}, NOW(), NOW(), ${i.position}, ${quote(i.title)}, ${quote(i.prompt)}, ${quote(i.tutorInstructions)}, ${i.showChatButton}, ${i.showNextButton}, m."id"`,
      `FROM "AssignmentModule" m`,
      `WHERE m."id" = ${quote(m.id)}`,
      `  AND NOT EXISTS (SELECT 1 FROM "AssignmentModuleInstruction" WHERE "id" = ${quote(i.id)});`,
      '',
      `INSERT INTO "AssignmentModuleInstructionButton" ("id", "createdAt", "updatedAt", "position", "label", "action", "assignmentModuleInstructionId")`,
      `SELECT ${quote(b.id)}, NOW(), NOW(), ${b.position}, ${quote(b.label)}, ${quote(b.action)}, i."id"`,
      `FROM "AssignmentModuleInstruction" i`,
      `WHERE i."id" = ${quote(i.id)}`,
      `  AND NOT EXISTS (SELECT 1 FROM "AssignmentModuleInstructionButton" WHERE "id" = ${quote(b.id)});`
    );
  }
  return `${parts.join('\n')}\n`;
}

/** Undoes the migration: removes only the rows it created, by id. */
export function buildApLangSynthesisRollbackSql(): string {
  const ids = (pick: (s: ApLangSynthesisStepRows) => string) =>
    AP_LANG_SYNTHESIS_STEP_ROWS.map((s) => `'${pick(s)}'`).join(', ');
  return [
    `-- Removes the AP Lang: Synthesis Essay type seeded by 20261210200100, by id.`,
    `-- Assignments made from it keep their rows only if this is not run; check first:`,
    `--   SELECT COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" = '${AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID}';`,
    `DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN (${ids((s) => s.button.id)});`,
    `DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN (${ids((s) => s.instruction.id)});`,
    `DELETE FROM "AssignmentModule" WHERE "id" IN (${ids((s) => s.module.id)});`,
    `DELETE FROM "AssignmentType" WHERE "id" = '${AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID}'`,
    `  AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = '${AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_ID}');`,
    '',
  ].join('\n');
}

/** The prod-fidelity fixture rows, so seeded databases get the type. */
export function buildApLangSynthesisFixtureRows() {
  const t = AP_LANG_SYNTHESIS_TYPE_ROW;
  return {
    assignmentType: {
      id: t.id,
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
      title: t.title,
      kind: t.kind,
      description: t.description,
      position: t.position,
      systemKey: null,
      archivedAt: null,
      ownerOrgId: null,
      ownerMembershipId: null,
      rubricId: null,
      scoringScaleJson: null,
      rubricJson: null,
      gradingPromptConfigJson: null,
      gradingOutputSchemaJson: null,
      gradingCalibrationNotes: null,
      collaborationSupported: false,
      gradingAssistantVersion: 1,
      gradingAssistantSourceTemplateId: null,
      gradingAssistantSourceTemplateSlug: null,
      tutorInstructions: t.tutorInstructions,
    },
    modules: AP_LANG_SYNTHESIS_STEP_ROWS.map(({ module: m }) => ({
      id: m.id,
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
      deletedAt: null,
      title: m.title,
      position: m.position,
      description: m.description,
      tutorInstructions: null,
      isSelfGuided: false,
      rubricAlignmentJson: null,
      assignmentTypeId: t.id,
    })),
    instructions: AP_LANG_SYNTHESIS_STEP_ROWS.map(
      ({ module: m, instruction: i }) => ({
        id: i.id,
        createdAt: SEEDED_AT,
        updatedAt: SEEDED_AT,
        position: i.position,
        title: i.title,
        prompt: i.prompt,
        tutorInstructions: i.tutorInstructions,
        showChatButton: i.showChatButton,
        assignmentModuleId: m.id,
        showNextButton: i.showNextButton,
      })
    ),
    buttons: AP_LANG_SYNTHESIS_STEP_ROWS.map(({ instruction: i, button: b }) => ({
      id: b.id,
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
      position: b.position,
      label: b.label,
      action: b.action,
      assignmentModuleInstructionId: i.id,
    })),
  };
}
