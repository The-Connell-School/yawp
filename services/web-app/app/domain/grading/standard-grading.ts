import { ACT_WRITING_ASSIGNMENT_TYPE_KIND, isActWritingTitle } from '~/domain/assignment-types/act-writing-assignment-type';
import { isAcapTdwAssignmentTypeKind } from '~/domain/assignment-types/acap-tdw-kinds';
import type { GradingAssistantStrictnessLevel } from './grading-assistant-strictness';

/**
 * Types scored on a fixed outside scale grade at one standard level (Brian,
 * Dec 10, 2026). ACT, and the ACAP TDW types on the state 4-4-2 (Dec 18).
 * AP types will join later. Beginner and Advanced would
 * shift the score after the fact, so the total would stop matching the domain
 * scores, and teachers would no longer see a real ACT score.
 */
export const STANDARD_GRADING_STRICTNESS_LEVEL: GradingAssistantStrictnessLevel =
  'intermediate';

export type StandardGradingTypeContext = {
  kind?: string | null;
  title?: string | null;
  systemKey?: string | null;
} | null | undefined;

export function assignmentTypeUsesStandardGrading(
  type: StandardGradingTypeContext
): boolean {
  if (!type) return false;
  if (type.kind === ACT_WRITING_ASSIGNMENT_TYPE_KIND) return true;
  if (isAcapTdwAssignmentTypeKind(type.kind)) return true;
  return isActWritingTitle(type.title);
}

/** The level to grade at: the standard one for these types, else the teacher's. */
export function effectiveStrictnessLevel(
  type: StandardGradingTypeContext,
  chosen: GradingAssistantStrictnessLevel
): GradingAssistantStrictnessLevel {
  return assignmentTypeUsesStandardGrading(type)
    ? STANDARD_GRADING_STRICTNESS_LEVEL
    : chosen;
}

/**
 * ACT is scored on Claude Opus 5.5 (Dec 10, 2026). On ACT's own scored
 * samples, the default model graded like a strict teacher and held strong
 * essays a point or two below ACT's scores. Opus 5.5 always thinks, so the
 * rubric call needs room for thinking on top of the JSON.
 */
export const STANDARD_GRADING_MODEL = 'claude-opus-5-5';
export const STANDARD_GRADING_MAX_TOKENS = 8000;

export function rubricEvaluationModelFor(type: StandardGradingTypeContext, defaultModel: string): string {
  return assignmentTypeUsesStandardGrading(type) ? STANDARD_GRADING_MODEL : defaultModel;
}

/**
 * The student Tutor step that scores a whole ACT essay ("Grade my Essay!").
 * It runs on the Grading Assistant's ACT model so a student's score and the
 * teacher's land as close as possible. Coaching steps keep the default model.
 */
export function isStandardGradingTutorStep(
  type: StandardGradingTypeContext,
  instructionTitle: string | null | undefined
): boolean {
  return assignmentTypeUsesStandardGrading(type) && /\bgrade my essay\b/i.test(instructionTitle ?? '');
}
