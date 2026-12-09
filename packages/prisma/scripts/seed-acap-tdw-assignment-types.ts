/* eslint-disable no-console */
/**
 * Creates the three Alabama ACAP Text-Dependent Writing assignment types
 * (Argument, Informative, Narrative, grades 6-8) for the Fairfield City
 * Schools pilot (Brian, Dec 9, 2026).
 *
 *   bun run --cwd packages/prisma seed-acap-tdw-assignment-types
 *   bun run --cwd packages/prisma seed-acap-tdw-assignment-types --org <organizationId> [--org <id>]
 *
 * Rollout: the types are platform types (no owner) and are granted to no one
 * by default, so running the seed changes nothing a teacher sees. Pass
 * `--org` for each pilot organization to switch the types on for it, or grant
 * them in admin.
 *
 * Idempotent, and it never overwrites an admin's edits: the General Tutor
 * Instructions and module text are seed-if-empty (RESEED_TUTOR_INSTRUCTIONS=true
 * forces them), modules are created only when the type has none, and the
 * rubric is written only while the type has no rubric of its own.
 */
import type { PrismaClient } from '../generated/prisma';
import { createPrismaClient } from './local-dev/connection';
import { tutorInstructionSeedUpdate } from './tutor-instructions-seed';
import { acapTdwAssignmentTypeContent } from './acap-tdw-module-data';
import {
  ACAP_TDW_KIND,
  ACAP_TDW_MODES,
  ACAP_TDW_PROMPT_CONFIG,
  ACAP_TDW_RUBRICS,
  ACAP_TDW_SCORING_SCALE,
  ACAP_TDW_TITLE,
  type AcapTdwMode,
} from '../../../services/web-app/app/domain/assignment-types/acap-tdw-rubrics';
import { DEFAULT_OUTPUT_SCHEMA_JSON } from '../../../services/web-app/app/domain/assignment-types/assignment-type-rubric.shared';
import { logScriptError } from '../../../services/web-app/app/utils/log-script-error.server';

const POSITION: Record<AcapTdwMode, number> = {
  argument: 70,
  informative: 71,
  narrative: 72,
};

const CALIBRATION_NOTES =
  'ACAP TDW: score each trait holistically on the state rubric, whole score points only. Purpose/Organization 0-4, Evidence (Development)/Elaboration 0-4, Conventions 0-2. Summary without reasoning tops out at 2 in Evidence/Elaboration.';

export async function ensureAcapTdwAssignmentType(
  prisma: PrismaClient,
  mode: AcapTdwMode
) {
  const content = acapTdwAssignmentTypeContent(mode);
  const kind = ACAP_TDW_KIND[mode];
  const existing = await prisma.assignmentType.findUnique({
    where: { kind },
    select: {
      id: true,
      tutorInstructions: true,
      rubricId: true,
      rubricJson: true,
    },
  });

  const assignmentType = existing
    ? await prisma.assignmentType.update({
        where: { id: existing.id },
        data: {
          title: ACAP_TDW_TITLE[mode],
          description: content.description,
          position: POSITION[mode],
          archivedAt: null,
          ...tutorInstructionSeedUpdate(
            { tutorInstructions: content.tutorInstructions },
            { tutorInstructions: existing.tutorInstructions }
          ),
        },
        select: { id: true },
      })
    : await prisma.assignmentType.create({
        data: {
          kind,
          title: ACAP_TDW_TITLE[mode],
          description: content.description,
          position: POSITION[mode],
          tutorInstructions: content.tutorInstructions,
        },
        select: { id: true },
      });

  if (!existing?.rubricId && !existing?.rubricJson) {
    await prisma.assignmentType.update({
      where: { id: assignmentType.id },
      data: {
        scoringScaleJson: ACAP_TDW_SCORING_SCALE as object,
        rubricJson: ACAP_TDW_RUBRICS[mode] as object,
        gradingPromptConfigJson: ACAP_TDW_PROMPT_CONFIG[mode] as object,
        gradingOutputSchemaJson: DEFAULT_OUTPUT_SCHEMA_JSON as object,
        gradingCalibrationNotes: CALIBRATION_NOTES,
      },
    });
  }

  const moduleCount = await prisma.assignmentModule.count({
    where: { assignmentTypeId: assignmentType.id, deletedAt: null },
  });
  if (moduleCount === 0) {
    for (const module of content.modules) {
      await prisma.assignmentModule.create({
        data: {
          assignmentTypeId: assignmentType.id,
          title: module.title,
          position: module.position,
          description: module.description,
          tutorInstructions: module.tutorInstructions,
          instructions: {
            create: module.steps.map((step) => ({
              title: step.title,
              position: step.position,
              prompt: step.prompt,
              tutorInstructions: step.tutorInstructions,
              showChatButton: step.showChatButton,
              showNextButton: true,
            })),
          },
        },
      });
    }
  }

  return { id: assignmentType.id, kind };
}

export async function grantAcapTdwAssignmentTypes(
  prisma: PrismaClient,
  organizationIds: string[],
  assignmentTypeIds: string[]
) {
  for (const organizationId of organizationIds) {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) {
      throw new Error(`acap_tdw_unknown_organization:${organizationId}`);
    }
    for (const assignmentTypeId of assignmentTypeIds) {
      await prisma.organizationAssignmentType.upsert({
        where: {
          organizationId_assignmentTypeId: { organizationId, assignmentTypeId },
        },
        create: { organizationId, assignmentTypeId },
        update: {},
      });
    }
  }
}

export async function seedAcapTdwAssignmentTypes(
  prisma: PrismaClient,
  { organizationIds = [] }: { organizationIds?: string[] } = {}
) {
  const types = [];
  for (const mode of ACAP_TDW_MODES) {
    types.push(await ensureAcapTdwAssignmentType(prisma, mode));
  }
  await grantAcapTdwAssignmentTypes(
    prisma,
    organizationIds,
    types.map((type) => type.id)
  );
  return { types, grantedOrganizations: organizationIds.length };
}

export function parseOrganizationArgs(argv: string[]): string[] {
  const ids: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--org' && argv[index + 1]) {
      ids.push(argv[index + 1]);
      index += 1;
    }
  }
  return ids;
}

if (import.meta.main) {
  const prisma = createPrismaClient();
  seedAcapTdwAssignmentTypes(prisma, {
    organizationIds: parseOrganizationArgs(process.argv.slice(2)),
  })
    .then((result) => {
      console.log('ACAP TDW assignment types ready:', result);
    })
    .catch((error) => {
      logScriptError(error);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
