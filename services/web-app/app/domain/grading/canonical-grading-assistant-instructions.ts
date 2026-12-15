/**
 * Canonical default Grading Assistant instructions for in-scope bundle types.
 * Used by regression tests and referenced when validating data migrations.
 */

import { CLASS_STARTER_PROMPT_CONFIG } from '~/domain/assignment-types/class-starter-rubric';
import { CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG } from '~/domain/assignment-types/claim-evidence-reasoning-assignment-type';
import { GALS_CLAIMS_PROMPT_CONFIG } from '~/domain/assignment-types/gals-claims-rubric';
import { ACT_WRITING_PROMPT_CONFIG } from '~/domain/assignment-types/act-writing-assignment-type';
import { PREWRITING_PROMPT_CONFIG } from '~/domain/assignment-types/prewriting-assignment-type';
import { THESIS_STATEMENT_PROMPT_CONFIG } from '~/domain/assignment-types/thesis-statement-assignment-type';
import { parseAssignmentTypeRubricConfig } from '~/domain/assignment-types/assignment-type-rubric-config';
import { buildExitTicketGradingAssistantPrompt } from '~/domain/assignment-types/exit-ticket-grading-assistant';
import shortResponseSource from '~/domain/rubrics/library/short-response.json';
import { typeReadingLevelLine } from './universal-grading-assistant-block';

export type ScopedGradingAssistantKind =
  | 'class_starter'
  | 'exit_ticket'
  | 'claim_evidence_reasoning'
  | 'five_paragraph_essay'
  | 'thesis_driven_essay'
  | 'prewriting'
  | 'thesis_statement'
  | 'short_response'
  | 'act_writing'
  | 'gals_claims';

export const SCOPED_GRADING_ASSISTANT_KINDS: ScopedGradingAssistantKind[] = [
  'class_starter',
  'exit_ticket',
  'claim_evidence_reasoning',
  'five_paragraph_essay',
  'thesis_driven_essay',
  'prewriting',
  'thesis_statement',
  'short_response',
  'act_writing',
  'gals_claims',
];

const fiveParagraphConfig = parseAssignmentTypeRubricConfig({
  assignmentTypeKind: 'five_paragraph_essay',
});
const thesisDrivenConfig = parseAssignmentTypeRubricConfig({
  assignmentTypeKind: 'thesis_driven_essay',
});

export const CANONICAL_GRADING_INSTRUCTIONS_BY_KIND: Record<
  ScopedGradingAssistantKind,
  string
> = {
  class_starter: CLASS_STARTER_PROMPT_CONFIG.gradingInstructions ?? '',
  exit_ticket: buildExitTicketGradingAssistantPrompt(),
  claim_evidence_reasoning:
    CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG.gradingInstructions ?? '',
  five_paragraph_essay: fiveParagraphConfig.promptConfig.gradingInstructions ?? '',
  thesis_driven_essay: thesisDrivenConfig.promptConfig.gradingInstructions ?? '',
  prewriting: PREWRITING_PROMPT_CONFIG.gradingInstructions ?? '',
  thesis_statement: THESIS_STATEMENT_PROMPT_CONFIG.gradingInstructions ?? '',
  short_response: shortResponseSource.promptConfig.gradingInstructions ?? '',
  act_writing: ACT_WRITING_PROMPT_CONFIG.gradingInstructions ?? '',
  gals_claims: GALS_CLAIMS_PROMPT_CONFIG.gradingInstructions ?? '',
};

export const EXPECTED_READING_LEVEL_LINE_BY_KIND: Partial<
  Record<ScopedGradingAssistantKind, string>
> = {
  class_starter: typeReadingLevelLine('9th'),
  exit_ticket: typeReadingLevelLine('9th'),
  claim_evidence_reasoning: typeReadingLevelLine('6th to 7th'),
  five_paragraph_essay: typeReadingLevelLine('8th'), // "an 8th"
  thesis_driven_essay: typeReadingLevelLine('10th'),
  prewriting: typeReadingLevelLine('10th'),
  thesis_statement: typeReadingLevelLine('10th'),
  short_response: typeReadingLevelLine('9th'),
  act_writing: typeReadingLevelLine('10th'),
  gals_claims: typeReadingLevelLine('3rd to 5th'),
};
