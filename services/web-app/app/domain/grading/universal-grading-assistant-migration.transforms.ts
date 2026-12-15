/**
 * Behavioral spec for the universal GA Prisma migration (apply + rollback).
 * Round-trip tests use this module; SQL embeds the same canonical strings.
 */

import { CANONICAL_GRADING_INSTRUCTIONS_BY_KIND } from './canonical-grading-assistant-instructions';
import {
  GALS_LEGACY_EMBEDDED_READING_LINES,
  stripLegacyEmbeddedReadingLines,
  stripPerTypeReadingLevelLines,
  typeReadingLevelLine,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
  UNIVERSAL_GRADING_ASSISTANT_HEADER,
  UNIVERSAL_READING_LEVEL_SECTION,
  ensureUniversalGradingBlock,
} from './universal-grading-assistant-block';

export const PRESET_UNIFIED_BY_KIND: Record<
  'thesis_driven_essay' | 'five_paragraph_essay',
  string
> = {
  thesis_driven_essay:
    CANONICAL_GRADING_INSTRUCTIONS_BY_KIND.thesis_driven_essay,
  five_paragraph_essay:
    CANONICAL_GRADING_INSTRUCTIONS_BY_KIND.five_paragraph_essay,
};

const READING_LEVEL_BY_RUBRIC_NAME: Record<string, string> = {
  'class-starter-engagement': '9th',
  'short-response': '9th',
  'c-e-r': '6th to 7th',
  'gals-claims': '3rd to 5th',
};

const READING_LEVEL_BY_ASSIGNMENT_KIND: Record<string, string | null> = {
  class_starter: '9th',
  exit_ticket: '9th',
  claim_evidence_reasoning: '6th to 7th',
  five_paragraph_essay: '8th',
  thesis_driven_essay: '10th',
  prewriting: '10th',
  thesis_statement: '10th',
  act_writing: '10th',
  gals_claims: '3rd to 5th',
};

const UNIVERSAL_TAIL =
  "If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.";

function stripPrependedUniversalBlock(text: string, linesToStrip: Iterable<string>): string {
  if (!text.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)) return text;
  const tailEnd = text.indexOf(UNIVERSAL_TAIL);
  if (tailEnd === -1) return text;
  let rest = text.slice(tailEnd + UNIVERSAL_TAIL.length).trimStart();
  for (const line of linesToStrip) {
    if (rest.startsWith(`${line}\n\n`)) {
      rest = rest.slice(line.length + 2);
    } else if (rest.startsWith(line)) {
      rest = rest.slice(line.length).trimStart();
    }
  }
  return rest;
}

const SIXTH_READING_LINE = typeReadingLevelLine('6th');
const EIGHTH_READING_LINE = typeReadingLevelLine('8th');

function insertReadingLevelAfterUniversalBlock(
  text: string,
  gradePhrase: string
): string {
  const line = typeReadingLevelLine(gradePhrase);
  if (!text.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER) || text.includes(line)) {
    return text;
  }
  const normalized = text.replace(
    `${UNIVERSAL_TAIL}\n\n${line}`,
    UNIVERSAL_TAIL
  );
  const body = normalized.startsWith(`${UNIVERSAL_GRADING_ASSISTANT_BLOCK}\n\n`)
    ? normalized.slice(UNIVERSAL_GRADING_ASSISTANT_BLOCK.length + 2)
    : normalized;
  const withoutLeadingLine = body.startsWith(`${line}\n\n`)
    ? body.slice(line.length + 2)
    : body;
  return `${UNIVERSAL_GRADING_ASSISTANT_BLOCK}\n\n${line}\n\n${withoutLeadingLine}`;
}

export type MigrationPresetRow = {
  kind: 'thesis_driven_essay' | 'five_paragraph_essay';
  gradingPromptConfigJson: {
    instructionsPreset?: string;
    gradingInstructions?: string;
  };
};

export function applyUniversalMigrationToInstructions(
  instructions: string,
  options: {
    rubricName?: string;
    assignmentKind?: string;
  }
): string {
  let out = ensureUniversalGradingBlock(instructions);

  if (options.rubricName === 'gals-claims' || options.rubricName === 'c-e-r') {
    out = stripLegacyEmbeddedReadingLines(out);
  }

  const rubricGrade = options.rubricName
    ? READING_LEVEL_BY_RUBRIC_NAME[options.rubricName]
    : undefined;
  if (rubricGrade) {
    out = insertReadingLevelAfterUniversalBlock(out, rubricGrade);
  }

  const kindGrade = options.assignmentKind
    ? READING_LEVEL_BY_ASSIGNMENT_KIND[options.assignmentKind]
    : undefined;
  if (kindGrade) {
    out = insertReadingLevelAfterUniversalBlock(out, kindGrade);
  }

  if (options.assignmentKind === 'five_paragraph_essay') {
    out = out.split(SIXTH_READING_LINE).join(EIGHTH_READING_LINE);
  }

  return out;
}

export function applyPresetOnlyAssignmentTypeMigration(
  row: MigrationPresetRow
): MigrationPresetRow['gradingPromptConfigJson'] {
  const preset = row.gradingPromptConfigJson.instructionsPreset?.trim();
  if (preset !== 'legacy_thesis_driven_essay') return row.gradingPromptConfigJson;
  if ((row.gradingPromptConfigJson.gradingInstructions ?? '').trim()) {
    return row.gradingPromptConfigJson;
  }
  const unified = PRESET_UNIFIED_BY_KIND[row.kind];
  const { instructionsPreset: _removed, ...rest } = row.gradingPromptConfigJson;
  return {
    ...rest,
    gradingInstructions: unified,
  };
}

export function rollbackUniversalMigrationToInstructions(
  instructions: string,
  options: {
    rubricName?: string;
    assignmentKind?: string;
    /** Original text before migration (for restoring GALS embedded line). */
    originalInstructions?: string;
  }
): string {
  let out = instructions;

  if (out.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)) {
    const linesToStrip = new Set<string>();
    const rubricGrade = options.rubricName
      ? READING_LEVEL_BY_RUBRIC_NAME[options.rubricName]
      : undefined;
    const kindGrade = options.assignmentKind
      ? READING_LEVEL_BY_ASSIGNMENT_KIND[options.assignmentKind]
      : undefined;
    if (rubricGrade) linesToStrip.add(typeReadingLevelLine(rubricGrade));
    if (kindGrade) linesToStrip.add(typeReadingLevelLine(kindGrade));

    if (options.assignmentKind === 'five_paragraph_essay') {
      out = out.split(EIGHTH_READING_LINE).join(SIXTH_READING_LINE);
    }

    if (UNIVERSAL_READING_LEVEL_SECTION && out.includes(UNIVERSAL_READING_LEVEL_SECTION)) {
      out = out.replace(
        `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.\n\n${UNIVERSAL_READING_LEVEL_SECTION}\n\nWHAT YOU CAN SEE.`,
        `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.\n\nWHAT YOU CAN SEE.`
      );
    }

    out = stripPrependedUniversalBlock(out, linesToStrip);
  }

  if (
    options.rubricName === 'gals-claims' &&
    options.originalInstructions
  ) {
    for (const legacy of GALS_LEGACY_EMBEDDED_READING_LINES) {
      if (
        options.originalInstructions.includes(legacy) &&
        !out.includes(legacy)
      ) {
        const heading = 'Grading Assistant instructions\n';
        if (out.includes(heading) && !out.includes(legacy)) {
          out = out.replace(heading, `${heading}${legacy}\n`);
          break;
        }
      }
    }
  }

  return out.trim();
}

export function rollbackPresetOnlyAssignmentTypeMigration(
  row: MigrationPresetRow
): MigrationPresetRow['gradingPromptConfigJson'] {
  const unified = PRESET_UNIFIED_BY_KIND[row.kind];
  const current = (row.gradingPromptConfigJson.gradingInstructions ?? '').trim();
  if (current !== unified) return row.gradingPromptConfigJson;
  const { gradingInstructions: _removed, ...rest } = row.gradingPromptConfigJson;
  return {
    ...rest,
    instructionsPreset: 'legacy_thesis_driven_essay',
  };
}

/** Full apply used in round-trip tests (preset rows handled separately). */
export function applyMigrationFixture(
  instructions: string,
  options: Parameters<typeof applyUniversalMigrationToInstructions>[1]
): string {
  return applyUniversalMigrationToInstructions(instructions, options);
}

export function rollbackMigrationFixture(
  migrated: string,
  options: Parameters<typeof rollbackUniversalMigrationToInstructions>[1]
): string {
  return rollbackUniversalMigrationToInstructions(migrated, options);
}

export function normalizeForRoundTripCompare(text: string): string {
  return stripPerTypeReadingLevelLines(stripLeadingDuplicateNewlines(text));
}

function stripLeadingDuplicateNewlines(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n').trim();
}