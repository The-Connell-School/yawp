/**
 * Seed builder for the ACAP Text-Dependent Writing types (Dec 18, 2026).
 *
 * The same pattern as the AP Lang types (ap-lang-type-seed.ts), with the
 * shape the ACAP packs need: several steps per module, a Tutor box on each
 * module (the DRAFTING or POLISHED register line), and the chat button off on
 * the Welcome step. One "Give me feedback!" button per step, no owner, and no
 * school grants: production schools see nothing until a type is granted to
 * them. A test pins the migration and the prod-fidelity fixtures to this
 * output.
 */

export type AcapTdwSeedStep = {
  readonly title: string;
  readonly prompt: string;
  readonly tutorInstructions: string;
  readonly showChatButton: boolean;
};

export type AcapTdwSeedModule = {
  readonly title: string;
  readonly description: string;
  readonly tutorInstructions: string;
  readonly steps: readonly AcapTdwSeedStep[];
};

export type AcapTdwTypeSeedConfig = {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly description: string;
  readonly position: number;
  readonly tutorInstructions: string;
  readonly modules: readonly AcapTdwSeedModule[];
  /** Short, unique per type; builds the 25-character module, instruction, and button ids. */
  readonly idCode: string;
};

export const ACAP_TDW_BUTTON_LABEL = 'Give me feedback!';

export const ACAP_TDW_SEEDED_AT = '2026-12-18T15:00:00.000Z';

const Q = '$acap$';

export function paddedId(prefix: string, n: number) {
  const digits = String(n);
  const width = 25 - prefix.length;
  if (width < digits.length) throw new Error(`id prefix too long: ${prefix}`);
  return `${prefix}${digits.padStart(width, '0')}`;
}

function quote(value: string) {
  if (value.includes(Q)) throw new Error(`ACAP text must not contain ${Q}`);
  return `${Q}${value}${Q}`;
}

export type AcapTdwSeedRows = ReturnType<typeof buildAcapTdwTypeRows>;

export function buildAcapTdwTypeRows(config: AcapTdwTypeSeedConfig) {
  if (config.id.length !== 25) throw new Error(`type id must be 25 characters: ${config.id}`);
  const totalSteps = config.modules.reduce((sum, m) => sum + m.steps.length, 0);
  let stepNumber = 0;
  const modules = config.modules.map((module, moduleIndex) => {
    const moduleId = paddedId(`c${config.idCode}m`, moduleIndex + 1);
    const instructions = module.steps.map((step, stepIndex) => {
      stepNumber += 1;
      const instructionId = paddedId(`c${config.idCode}i`, stepNumber);
      return {
        instruction: {
          id: instructionId,
          title: step.title,
          position: stepIndex,
          prompt: step.prompt,
          tutorInstructions: step.tutorInstructions,
          showChatButton: step.showChatButton,
          showNextButton: stepNumber < totalSteps,
          assignmentModuleId: moduleId,
        },
        button: {
          id: paddedId(`c${config.idCode}b`, stepNumber),
          position: 0,
          label: ACAP_TDW_BUTTON_LABEL,
          action: 'response' as const,
          assignmentModuleInstructionId: instructionId,
        },
      };
    });
    return {
      module: {
        id: moduleId,
        title: module.title,
        position: moduleIndex,
        description: module.description,
        tutorInstructions: module.tutorInstructions,
        assignmentTypeId: config.id,
      },
      instructions,
    };
  });
  return {
    type: {
      id: config.id,
      title: config.title,
      kind: config.kind,
      description: config.description,
      position: config.position,
      tutorInstructions: config.tutorInstructions,
    },
    modules,
  };
}

export function acapTdwMigrationSql(configs: readonly AcapTdwTypeSeedConfig[]): string {
  const parts: string[] = [
    `SET lock_timeout = '5s';`,
    '',
    `-- ACAP Text-Dependent Writing practice types, grades 6 to 8 (Brian, Dec 18, 2026).`,
    `-- GENERATED from packages/prisma/scripts/acap-tdw/; edit those files and run`,
    `-- \`bun run --cwd packages/prisma write-acap-tdw-migration\`, never this file.`,
    `-- Create-only, no owner and no school grants: production schools see nothing`,
    `-- until a type is granted to them.`,
  ];
  for (const config of configs) {
    const { type: t, modules } = buildAcapTdwTypeRows(config);
    parts.push(
      '',
      `-- ===== ${t.title} =====`,
      `INSERT INTO "AssignmentType" ("id", "createdAt", "updatedAt", "title", "kind", "description", "position", "tutorInstructions", "ownerOrgId")`,
      `SELECT ${quote(t.id)}, NOW(), NOW(), ${quote(t.title)}, ${quote(t.kind)}, ${quote(t.description)}, ${t.position}, ${quote(t.tutorInstructions)}, NULL`,
      `WHERE NOT EXISTS (SELECT 1 FROM "AssignmentType" WHERE "kind" = ${quote(t.kind)} OR "id" = ${quote(t.id)});`
    );
    for (const { module: m, instructions } of modules) {
      parts.push(
        '',
        `-- module ${m.position + 1}: ${m.title}`,
        `INSERT INTO "AssignmentModule" ("id", "createdAt", "updatedAt", "title", "position", "description", "tutorInstructions", "assignmentTypeId")`,
        `SELECT ${quote(m.id)}, NOW(), NOW(), ${quote(m.title)}, ${m.position}, ${quote(m.description)}, ${quote(m.tutorInstructions)}, t."id"`,
        `FROM "AssignmentType" t`,
        `WHERE t."id" = ${quote(t.id)}`,
        `  AND NOT EXISTS (SELECT 1 FROM "AssignmentModule" WHERE "id" = ${quote(m.id)});`
      );
      for (const { instruction: i, button: b } of instructions) {
        parts.push(
          '',
          `-- step: ${i.title}`,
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
    }
  }
  return `${parts.join('\n')}\n`;
}

export function acapTdwRollbackSql(configs: readonly AcapTdwTypeSeedConfig[]): string {
  const lines = [
    `-- Removes the ACAP TDW types seeded by this migration, by id. A type that`,
    `-- already has assignments is kept (with its steps); check first:`,
    `--   SELECT "assignmentTypeId", COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" LIKE 'cacap%' GROUP BY 1;`,
  ];
  for (const config of configs) {
    const { type: t, modules } = buildAcapTdwTypeRows(config);
    const list = (ids: string[]) => ids.map((id) => `'${id}'`).join(', ');
    const instructions = modules.flatMap((m) => m.instructions);
    const unused = `NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = '${t.id}')`;
    lines.push(
      '',
      `-- ${t.title}`,
      `DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN (${list(instructions.map((s) => s.button.id))}) AND ${unused};`,
      `DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN (${list(instructions.map((s) => s.instruction.id))}) AND ${unused};`,
      `DELETE FROM "AssignmentModule" WHERE "id" IN (${list(modules.map((m) => m.module.id))}) AND ${unused};`,
      `DELETE FROM "AssignmentType" WHERE "id" = '${t.id}' AND ${unused};`
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Rows in the prod-fidelity fixture shape, so previews and local dev get the types. */
export function acapTdwFixtureRows(configs: readonly AcapTdwTypeSeedConfig[]) {
  const at = ACAP_TDW_SEEDED_AT;
  const rows = configs.map(buildAcapTdwTypeRows);
  return {
    assignmentTypes: rows.map(({ type: t }) => ({
      id: t.id,
      createdAt: at,
      updatedAt: at,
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
      gradingAssistantVersion: 1,
      gradingAssistantSourceTemplateId: null,
      gradingAssistantSourceTemplateSlug: null,
      tutorInstructions: t.tutorInstructions,
    })),
    assignmentModules: rows.flatMap(({ modules }) =>
      modules.map(({ module: m }) => ({
        id: m.id,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        title: m.title,
        position: m.position,
        description: m.description,
        tutorInstructions: m.tutorInstructions,
        isSelfGuided: false,
        rubricAlignmentJson: null,
        assignmentTypeId: m.assignmentTypeId,
      }))
    ),
    assignmentModuleInstructions: rows.flatMap(({ modules }) =>
      modules.flatMap(({ instructions }) =>
        instructions.map(({ instruction: i }) => ({
          id: i.id,
          createdAt: at,
          updatedAt: at,
          position: i.position,
          title: i.title,
          prompt: i.prompt,
          tutorInstructions: i.tutorInstructions,
          showChatButton: i.showChatButton,
          showNextButton: i.showNextButton,
          assignmentModuleId: i.assignmentModuleId,
        }))
      )
    ),
    assignmentModuleInstructionButtons: rows.flatMap(({ modules }) =>
      modules.flatMap(({ instructions }) =>
        instructions.map(({ button: b }) => ({
          id: b.id,
          createdAt: at,
          updatedAt: at,
          position: b.position,
          label: b.label,
          action: b.action,
          assignmentModuleInstructionId: b.assignmentModuleInstructionId,
        }))
      )
    ),
  };
}

/**
 * Preview-only refresh. A PR preview keeps its database between deploys, so an
 * edit to the create-only migration above never reaches it. This SQL brings
 * the ACAP rows in an existing database up to the current text and structure:
 * it updates or inserts every row by id and deletes steps and modules that no
 * longer exist (their progress rows cascade). Written by
 *   bun run --cwd packages/prisma write-acap-tdw-migration --refresh
 * as a new timestamped migration. Delete all refresh migrations before merge:
 * the main migration already holds the final text.
 */
export function acapTdwRefreshSql(configs: readonly AcapTdwTypeSeedConfig[]): string {
  const parts: string[] = [
    `SET lock_timeout = '5s';`,
    '',
    `-- PREVIEW-ONLY refresh of the ACAP TDW rows. GENERATED; delete before merge.`,
  ];
  for (const config of configs) {
    const { type: t, modules } = buildAcapTdwTypeRows(config);
    const list = (ids: string[]) => ids.map((id) => quote(id)).join(', ');
    const moduleIds = modules.map((m) => m.module.id);
    const instructionIds = modules.flatMap((m) => m.instructions.map((s) => s.instruction.id));
    parts.push(
      '',
      `-- ===== ${t.title} =====`,
      `UPDATE "AssignmentType" SET "updatedAt" = NOW(), "title" = ${quote(t.title)}, "description" = ${quote(t.description)}, "position" = ${t.position}, "tutorInstructions" = ${quote(t.tutorInstructions)}`,
      `WHERE "id" = ${quote(t.id)};`,
      `DELETE FROM "AssignmentModule" WHERE "assignmentTypeId" = ${quote(t.id)} AND "id" NOT IN (${list(moduleIds)});`,
      `DELETE FROM "AssignmentModuleInstruction" WHERE "assignmentModuleId" IN (${list(moduleIds)}) AND "id" NOT IN (${list(instructionIds)});`
    );
    for (const { module: m, instructions } of modules) {
      parts.push(
        `INSERT INTO "AssignmentModule" ("id", "createdAt", "updatedAt", "title", "position", "description", "tutorInstructions", "assignmentTypeId")`,
        `SELECT ${quote(m.id)}, NOW(), NOW(), ${quote(m.title)}, ${m.position}, ${quote(m.description)}, ${quote(m.tutorInstructions)}, t."id" FROM "AssignmentType" t WHERE t."id" = ${quote(t.id)}`,
        `ON CONFLICT ("id") DO UPDATE SET "updatedAt" = NOW(), "title" = EXCLUDED."title", "position" = EXCLUDED."position", "description" = EXCLUDED."description", "tutorInstructions" = EXCLUDED."tutorInstructions", "assignmentTypeId" = EXCLUDED."assignmentTypeId";`
      );
      for (const { instruction: i, button: b } of instructions) {
        parts.push(
          `INSERT INTO "AssignmentModuleInstruction" ("id", "createdAt", "updatedAt", "position", "title", "prompt", "tutorInstructions", "showChatButton", "showNextButton", "assignmentModuleId")`,
          `SELECT ${quote(i.id)}, NOW(), NOW(), ${i.position}, ${quote(i.title)}, ${quote(i.prompt)}, ${quote(i.tutorInstructions)}, ${i.showChatButton}, ${i.showNextButton}, m."id" FROM "AssignmentModule" m WHERE m."id" = ${quote(m.id)}`,
          `ON CONFLICT ("id") DO UPDATE SET "updatedAt" = NOW(), "position" = EXCLUDED."position", "title" = EXCLUDED."title", "prompt" = EXCLUDED."prompt", "tutorInstructions" = EXCLUDED."tutorInstructions", "showChatButton" = EXCLUDED."showChatButton", "showNextButton" = EXCLUDED."showNextButton", "assignmentModuleId" = EXCLUDED."assignmentModuleId";`,
          `INSERT INTO "AssignmentModuleInstructionButton" ("id", "createdAt", "updatedAt", "position", "label", "action", "assignmentModuleInstructionId")`,
          `SELECT ${quote(b.id)}, NOW(), NOW(), ${b.position}, ${quote(b.label)}, ${quote(b.action)}, i."id" FROM "AssignmentModuleInstruction" i WHERE i."id" = ${quote(i.id)}`,
          `ON CONFLICT ("id") DO UPDATE SET "updatedAt" = NOW(), "position" = EXCLUDED."position", "label" = EXCLUDED."label", "action" = EXCLUDED."action", "assignmentModuleInstructionId" = EXCLUDED."assignmentModuleInstructionId";`
        );
      }
    }
  }
  return `${parts.join('\n')}\n`;
}
