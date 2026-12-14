/**
 * Shared seed builder for the AP Lang practice types added after Synthesis
 * (Rhetorical Analysis, Argument). Each type is seeded by code the same way
 * Synthesis is (see ap-lang-synthesis-assignment-type-data.ts, which keeps its
 * own copy so its pinned migration never changes): one module per step, one
 * instruction per module, one "Give me feedback!" button per instruction, no
 * owner and no school grants. A test pins each migration to this output.
 */

export type ApLangStepText = {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly prompt: string;
  readonly tutorInstructions: string;
};

export type ApLangTypeSeedConfig = {
  id: string;
  kind: string;
  title: string;
  description: string;
  position: number;
  tutorInstructions: string;
  steps: readonly ApLangStepText[];
  /** Prefixes for the 25-character module, instruction, and button ids. */
  idPrefixes: { module: string; instruction: string; button: string };
  migrationName: string;
  sourceFile: string;
};

export type ApLangStepRows = {
  module: { id: string; title: string; position: number; description: string };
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

/** The standard button on every step (Brian, Dec 10). */
export const AP_LANG_BUTTON_LABEL = 'Give me feedback!';

const SEEDED_AT = '2026-12-10T20:00:00.000Z';
const Q = '$aplang$';

export function paddedId(prefix: string, n: number) {
  return `${prefix}${String(n).padStart(25 - prefix.length, '0')}`;
}

function quote(value: string) {
  if (value.includes(Q)) {
    throw new Error(`AP Lang text must not contain ${Q}`);
  }
  return `${Q}${value}${Q}`;
}

export function buildApLangTypeSeed(config: ApLangTypeSeedConfig) {
  const typeRow = {
    id: config.id,
    title: config.title,
    kind: config.kind,
    description: config.description,
    position: config.position,
    tutorInstructions: config.tutorInstructions,
  } as const;

  const stepRows: ApLangStepRows[] = config.steps.map((step, index) => {
    const n = index + 1;
    const isLast = index === config.steps.length - 1;
    return {
      module: {
        id: paddedId(config.idPrefixes.module, n),
        title: step.title,
        position: index,
        description: step.description,
      },
      instruction: {
        id: paddedId(config.idPrefixes.instruction, n),
        title: step.title,
        position: 0,
        prompt: step.prompt,
        tutorInstructions: step.tutorInstructions,
        showChatButton: true,
        showNextButton: !isLast,
      },
      button: {
        id: paddedId(config.idPrefixes.button, n),
        position: 0,
        label: AP_LANG_BUTTON_LABEL,
        action: 'response',
      },
    };
  });

  function migrationSql(): string {
    const t = typeRow;
    const parts: string[] = [
      `SET lock_timeout = '5s';`,
      '',
      `-- ${t.title}, seeded by code (Brian, Dec 10, 2026).`,
      `-- GENERATED from packages/prisma/scripts/${config.sourceFile};`,
      `-- edit that file and regenerate, never this one. Create-only, no owner and no`,
      `-- school grants: production schools see nothing until it is granted to them.`,
      '',
      `-- type`,
      `INSERT INTO "AssignmentType" ("id", "createdAt", "updatedAt", "title", "kind", "description", "position", "tutorInstructions", "ownerOrgId")`,
      `SELECT ${quote(t.id)}, NOW(), NOW(), ${quote(t.title)}, ${quote(t.kind)}, ${quote(t.description)}, ${t.position}, ${quote(t.tutorInstructions)}, NULL`,
      `WHERE NOT EXISTS (SELECT 1 FROM "AssignmentType" WHERE "kind" = ${quote(t.kind)} OR "id" = ${quote(t.id)});`,
    ];
    for (const step of stepRows) {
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

  function rollbackSql(): string {
    const ids = (pick: (s: ApLangStepRows) => string) =>
      stepRows.map((s) => `'${pick(s)}'`).join(', ');
    return [
      `-- Removes the ${config.title} type seeded by ${config.migrationName}, by id.`,
      `-- Assignments made from it keep their rows only if this is not run; check first:`,
      `--   SELECT COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" = '${config.id}';`,
      `DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN (${ids((s) => s.button.id)});`,
      `DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN (${ids((s) => s.instruction.id)});`,
      `DELETE FROM "AssignmentModule" WHERE "id" IN (${ids((s) => s.module.id)});`,
      `DELETE FROM "AssignmentType" WHERE "id" = '${config.id}'`,
      `  AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = '${config.id}');`,
      '',
    ].join('\n');
  }

  function fixtureRows() {
    const t = typeRow;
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
      modules: stepRows.map(({ module: m }) => ({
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
      instructions: stepRows.map(({ module: m, instruction: i }) => ({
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
      })),
      buttons: stepRows.map(({ instruction: i, button: b }) => ({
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

  return { config, typeRow, stepRows, migrationSql, rollbackSql, fixtureRows };
}

export type ApLangTypeSeed = ReturnType<typeof buildApLangTypeSeed>;
