import { rubricCategories } from '~/domain/grading/rubric';
import { composeGradingAssistantInstructions } from '~/domain/grading/universal-grading-assistant-block';
import {
  gradingAssistantRubricInstructions,
  gradingAssistantScoreScaleInstructions,
} from '~/domain/grading/rubric-instructions';
import {
  DEFAULT_OUTPUT_SCHEMA_JSON,
  parsePromptConfig,
  parseRubric,
  parseScoringScale,
  type PromptConfigData,
  type RubricCategory,
  type RubricData,
  type ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';
import {
  ACT_WRITING_ASSIGNMENT_TYPE_KIND,
  ACT_WRITING_CALIBRATION_NOTES,
  ACT_WRITING_PROMPT_CONFIG,
  ACT_WRITING_RUBRIC,
  ACT_WRITING_SCORING_SCALE,
} from './act-writing-assignment-type';
import { DAILY_PAGES_ASSIGNMENT_TYPE_KIND } from './daily-pages-rubric';
import {
  ACAP_TDW_CALIBRATION_NOTES,
  ACAP_TDW_SCORING_SCALE,
  acapTdwRubricConfigs,
} from './acap-tdw-assignment-types';
import {
  CLASS_STARTER_ASSIGNMENT_TYPE_KIND,
  CLASS_STARTER_PROMPT_CONFIG,
  CLASS_STARTER_RUBRIC,
  CLASS_STARTER_SCORING_SCALE,
} from './class-starter-rubric';
import { EXIT_TICKET_ASSIGNMENT_TYPE_KIND } from './exit-ticket';
import {
  EXIT_TICKET_PROMPT_CONFIG,
  EXIT_TICKET_RUBRIC,
  EXIT_TICKET_SCORING_SCALE,
} from './exit-ticket-rubric';
import {
  DAILY_PAGES_ENGAGEMENT_PROMPT_CONFIG,
  DAILY_PAGES_ENGAGEMENT_RUBRIC,
  DAILY_PAGES_ENGAGEMENT_SCALING_RULE,
  DAILY_PAGES_ENGAGEMENT_SCORING_SCALE,
} from './daily-pages-engagement-rubric';
import {
  PREWRITING_ASSIGNMENT_TYPE_KIND,
  PREWRITING_PROMPT_CONFIG,
  PREWRITING_RUBRIC,
  PREWRITING_SCORING_SCALE,
} from './prewriting-assignment-type';
import {
  THESIS_STATEMENT_ASSIGNMENT_TYPE_KIND,
  THESIS_STATEMENT_PROMPT_CONFIG,
  THESIS_STATEMENT_RUBRIC,
  THESIS_STATEMENT_SCORING_SCALE,
} from './thesis-statement-assignment-type';
import {
  GALS_CLAIMS_ASSIGNMENT_TYPE_KIND,
  GALS_CLAIMS_PROMPT_CONFIG,
  GALS_CLAIMS_RUBRIC,
  GALS_CLAIMS_SCORING_SCALE,
} from './gals-claims-rubric';
import {
  STRODE_AUTOBIOGRAPHY_ASSIGNMENT_TYPE_KIND,
  STRODE_AUTOBIOGRAPHY_CALIBRATION_NOTES,
  STRODE_AUTOBIOGRAPHY_PROMPT_CONFIG,
  STRODE_AUTOBIOGRAPHY_RUBRIC,
  STRODE_AUTOBIOGRAPHY_SCORING_SCALE,
} from './strode-autobiography-rubric';
import {
  CLAIM_EVIDENCE_REASONING_ASSIGNMENT_TYPE_KIND,
  CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG,
  CLAIM_EVIDENCE_REASONING_RUBRIC,
  CLAIM_EVIDENCE_REASONING_SCORING_SCALE,
} from './claim-evidence-reasoning-assignment-type';

export const MODULE_RUBRIC_RELATIONSHIPS = [
  'primary',
  'supporting',
  'preparatory',
  'not-applicable',
] as const;

export type ModuleRubricRelationship =
  (typeof MODULE_RUBRIC_RELATIONSHIPS)[number];

export type AssignmentTypeRubricConfigSource =
  | 'assignment-type'
  | 'thesis-default'
  | 'daily-pages-short-form-default'
  | 'daily-pages-engagement-default'
  | 'class-starter-default'
  | 'exit-ticket-default'
  | 'gals-claims-default'
  | 'strode-autobiography-default'
  | 'act-writing-default'
  | 'acap-tdw-default';

export type AssignmentTypeRubricConfigInput = {
  /**
   * The assignment type's `kind`, which picks the default rubric an assignment
   * type falls back to when it has not saved one of its own.
   */
  assignmentTypeKind?: string | null;
  scoringScaleJson?: unknown;
  rubricJson?: unknown;
  gradingPromptConfigJson?: unknown;
  gradingOutputSchemaJson?: unknown;
  gradingCalibrationNotes?: string | null;
};

export type AssignmentTypeRubricConfig = {
  source: AssignmentTypeRubricConfigSource;
  scoringScale: ScoringScaleData;
  rubric: RubricData;
  promptConfig: PromptConfigData;
  outputSchema: Record<string, unknown>;
  calibrationNotes: string | null;
  /**
   * True when this is the assignment type's own rubric but some of its
   * categories are missing a key, label, description, or weight. The rubric is
   * still used — the flag exists so the incompleteness is surfaced to whoever
   * is grading rather than quietly changing which rubric applies.
   */
  rubricIncomplete: boolean;
  /**
   * What to call this config when it did not come from the assignment type's
   * own saved rubric. Undefined for `assignment-type`, which uses the title.
   */
  defaultLabel?: string;
};

export type ModuleRubricAlignment = Record<string, ModuleRubricRelationship>;

const relationshipSet = new Set<string>(MODULE_RUBRIC_RELATIONSHIPS);

const thesisRubric: RubricData = {
  categories: rubricCategories.map((category) => ({
    key: category.key,
    label: category.label,
    description: category.description,
    weight: category.weight,
  })),
};

const legacyThesisDrivenEssayTypeInstructions = `${gradingAssistantRubricInstructions}\n\n${gradingAssistantScoreScaleInstructions}`;

const thesisPromptConfig: PromptConfigData = {
  gradingInstructions: composeGradingAssistantInstructions({
    typeInstructions: legacyThesisDrivenEssayTypeInstructions,
    readingLevelGradePhrase: '10th',
  }),
};

const thesisDefaultConfig: AssignmentTypeRubricConfig = {
  source: 'thesis-default',
  scoringScale: parseScoringScale(null),
  rubric: thesisRubric,
  promptConfig: thesisPromptConfig,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'Represents the pre-existing Yawp thesis-driven essay grading assistant path.',
  rubricIncomplete: false,
  defaultLabel: 'Thesis-driven essay grading assistant',
};

const fiveParagraphEssayPromptConfig: PromptConfigData = {
  gradingInstructions: composeGradingAssistantInstructions({
    typeInstructions: legacyThesisDrivenEssayTypeInstructions,
    readingLevelGradePhrase: '8th',
  }),
};

const fiveParagraphEssayConfig: AssignmentTypeRubricConfig = {
  source: 'thesis-default',
  scoringScale: parseScoringScale(null),
  rubric: thesisRubric,
  promptConfig: fiveParagraphEssayPromptConfig,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'The platform 5-Paragraph Essay uses the thesis-driven essay grading assistant path.',
  rubricIncomplete: false,
  defaultLabel: 'The 5-Paragraph Essay grading assistant',
};

/**
 * The rubric an assignment type falls back to when it has saved none of its
 * own, keyed by `AssignmentType.kind`. Every kind that is not listed keeps
 * falling back to the thesis-driven essay rubric, which is what every
 * assignment type did before this registry existed.
 *
 * A kind listed here needs no data migration: an existing row picks its default
 * up on the next grading run, and a row that saved its own rubric still wins.
 */
const prewritingConfig: AssignmentTypeRubricConfig = {
  source: 'assignment-type',
  scoringScale: PREWRITING_SCORING_SCALE,
  rubric: PREWRITING_RUBRIC,
  promptConfig: PREWRITING_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'Standalone pre-writing: exploratory effort and movement toward a specific focus.',
  rubricIncomplete: false,
};

const thesisStatementConfig: AssignmentTypeRubricConfig = {
  source: 'assignment-type',
  scoringScale: THESIS_STATEMENT_SCORING_SCALE,
  rubric: THESIS_STATEMENT_RUBRIC,
  promptConfig: THESIS_STATEMENT_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'Standalone thesis statement: one arguable sentence with observation and analysis.',
  rubricIncomplete: false,
};

/** Daily Pages: Brian 2026-10-02 engagement tiers with proportional point scaling. */
const dailyPagesEngagementOutputSchema = {
  ...DEFAULT_OUTPUT_SCHEMA_JSON,
  assignmentPointScaling: DAILY_PAGES_ENGAGEMENT_SCALING_RULE,
  scoringMode: 'holistic_tier' as const,
};

const dailyPagesEngagementConfig: AssignmentTypeRubricConfig = {
  source: 'daily-pages-engagement-default',
  scoringScale: DAILY_PAGES_ENGAGEMENT_SCORING_SCALE,
  rubric: DAILY_PAGES_ENGAGEMENT_RUBRIC,
  promptConfig: DAILY_PAGES_ENGAGEMENT_PROMPT_CONFIG,
  outputSchema: dailyPagesEngagementOutputSchema,
  calibrationNotes:
    'Brian Connell merged Daily Pages engagement rubric (2026-10-02): proportional Excellent / Good / Needs More / Not Present tiers for any teacher-set total from 5 up.',
  rubricIncomplete: false,
  defaultLabel: 'Daily Pages engagement',
};

const classStarterConfig: AssignmentTypeRubricConfig = {
  source: 'class-starter-default',
  scoringScale: CLASS_STARTER_SCORING_SCALE,
  rubric: CLASS_STARTER_RUBRIC,
  promptConfig: CLASS_STARTER_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'Class Starter judges engagement only — that the student wrote and reflected — with overall feedback and no grammar highlighting.',
  rubricIncomplete: false,
  defaultLabel: 'Class Starter engagement',
};

const galsClaimsConfig: AssignmentTypeRubricConfig = {
  source: 'gals-claims-default',
  scoringScale: GALS_CLAIMS_SCORING_SCALE,
  rubric: GALS_CLAIMS_RUBRIC,
  promptConfig: GALS_CLAIMS_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'GALS Claims (Brian 2026-11-02): grade only the sentence after "My claim:" on Excellent vs Needs Some Improvement.',
  rubricIncomplete: false,
  defaultLabel: 'GALS Claims',
};

const claimEvidenceReasoningConfig: AssignmentTypeRubricConfig = {
  source: 'assignment-type',
  scoringScale: CLAIM_EVIDENCE_REASONING_SCORING_SCALE,
  rubric: CLAIM_EVIDENCE_REASONING_RUBRIC,
  promptConfig: CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes:
    'C-E-R (Claim-Evidence-Reasoning): grade claim, evidence, and reasoning as distinct moves.',
  rubricIncomplete: false,
  defaultLabel: 'C-E-R',
};

const strodeAutobiographyConfig: AssignmentTypeRubricConfig = {
  source: 'strode-autobiography-default',
  scoringScale: STRODE_AUTOBIOGRAPHY_SCORING_SCALE,
  rubric: STRODE_AUTOBIOGRAPHY_RUBRIC,
  promptConfig: STRODE_AUTOBIOGRAPHY_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes: STRODE_AUTOBIOGRAPHY_CALIBRATION_NOTES,
  rubricIncomplete: false,
  defaultLabel: 'Strode ENG 101 Autobiographical Narrative',
};

const actWritingConfig: AssignmentTypeRubricConfig = {
  source: 'act-writing-default',
  scoringScale: ACT_WRITING_SCORING_SCALE,
  rubric: ACT_WRITING_RUBRIC,
  promptConfig: ACT_WRITING_PROMPT_CONFIG,
  outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
  calibrationNotes: ACT_WRITING_CALIBRATION_NOTES,
  rubricIncomplete: false,
  defaultLabel: 'ACT Writing',
};

// ACAP Text-Dependent Writing (Dec 18, 2026): one state 4-4-2 rubric per type.
const acapTdwConfigsByKind: Record<string, AssignmentTypeRubricConfig> =
  Object.fromEntries(
    acapTdwRubricConfigs().map(({ kind, title, rubric, promptConfig }) => [
      kind,
      {
        source: 'acap-tdw-default',
        scoringScale: ACAP_TDW_SCORING_SCALE,
        rubric,
        promptConfig,
        outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
        calibrationNotes: ACAP_TDW_CALIBRATION_NOTES,
        rubricIncomplete: false,
        defaultLabel: title,
      } satisfies AssignmentTypeRubricConfig,
    ])
  );

const defaultRubricConfigsByKind: Record<string, AssignmentTypeRubricConfig> = {
  ...acapTdwConfigsByKind,
  [DAILY_PAGES_ASSIGNMENT_TYPE_KIND]: dailyPagesEngagementConfig,
  [CLASS_STARTER_ASSIGNMENT_TYPE_KIND]: classStarterConfig,
  [EXIT_TICKET_ASSIGNMENT_TYPE_KIND]: {
    source: 'exit-ticket-default',
    scoringScale: EXIT_TICKET_SCORING_SCALE,
    rubric: EXIT_TICKET_RUBRIC,
    promptConfig: EXIT_TICKET_PROMPT_CONFIG,
    outputSchema: { ...DEFAULT_OUTPUT_SCHEMA_JSON },
    calibrationNotes:
      'Exit Tickets judge understanding only, scored inside written bands so the grade honors the point value, with overall feedback and no grammar highlighting.',
    rubricIncomplete: false,
    defaultLabel: 'Exit Ticket understanding',
  },
  [PREWRITING_ASSIGNMENT_TYPE_KIND]: prewritingConfig,
  [THESIS_STATEMENT_ASSIGNMENT_TYPE_KIND]: thesisStatementConfig,
  [GALS_CLAIMS_ASSIGNMENT_TYPE_KIND]: galsClaimsConfig,
  [CLAIM_EVIDENCE_REASONING_ASSIGNMENT_TYPE_KIND]: claimEvidenceReasoningConfig,
  [STRODE_AUTOBIOGRAPHY_ASSIGNMENT_TYPE_KIND]: strodeAutobiographyConfig,
  [ACT_WRITING_ASSIGNMENT_TYPE_KIND]: actWritingConfig,
  five_paragraph_essay: fiveParagraphEssayConfig,
  thesis_driven_essay: {
    ...thesisDefaultConfig,
    source: 'assignment-type',
    defaultLabel: 'Thesis-driven essay grading assistant',
  },
};

function getDefaultRubricConfig(
  assignmentTypeKind: string | null | undefined
): AssignmentTypeRubricConfig {
  if (!assignmentTypeKind) return thesisDefaultConfig;
  return defaultRubricConfigsByKind[assignmentTypeKind] ?? thesisDefaultConfig;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function parseOutputSchema(raw: unknown): Record<string, unknown> {
  return isRecord(raw) ? raw : { ...DEFAULT_OUTPUT_SCHEMA_JSON };
}

export type AssignmentTypeRubricCompleteness = 'none' | 'partial' | 'complete';

function isCategoryComplete(category: RubricCategory) {
  return Boolean(
    category.key.trim() &&
      category.label.trim() &&
      category.description.trim() &&
      Number.isFinite(category.weight)
  );
}

/**
 * How much of an assignment type's own rubric an admin actually filled in.
 *
 * `partial` is the case worth naming: at least one category is usable and at
 * least one is not. Treating that as owned grades against a half-written
 * rubric; treating it as unowned swaps the whole rubric for the thesis default
 * behind the admin's back. Neither is acceptable silently, so the reading path
 * keeps the rubric and the partial state is reported loudly instead.
 */
export function classifyAssignmentTypeRubric(
  rubric: RubricData
): AssignmentTypeRubricCompleteness {
  if (rubric.categories.length === 0) return 'none';
  if (rubric.categories.every(isCategoryComplete)) return 'complete';
  if (rubric.categories.some(isCategoryComplete)) return 'partial';
  return 'none';
}

/**
 * Reading: permissive on purpose. A rubric with any usable category stays the
 * assignment type's own, so no persisted rubric ever changes out from under
 * scores that were already entered against it.
 */
export function hasAssignmentTypeOwnedRubric(rubric: RubricData) {
  return classifyAssignmentTypeRubric(rubric) !== 'none';
}

/**
 * Writing: strict. Save-time guards use this so a partial rubric cannot be
 * newly introduced, which is the only point at which blocking is safe.
 */
export function isRubricFullyPopulated(rubric: RubricData) {
  return classifyAssignmentTypeRubric(rubric) === 'complete';
}

export function getThesisDefaultRubricConfig(): AssignmentTypeRubricConfig {
  return parseAssignmentTypeRubricConfig({});
}

export function parseAssignmentTypeRubricConfig(
  input: AssignmentTypeRubricConfigInput
): AssignmentTypeRubricConfig {
  const rubric = parseRubric(input.rubricJson);
  const completeness = classifyAssignmentTypeRubric(rubric);

  if (completeness === 'none') {
    const defaultConfig = getDefaultRubricConfig(input.assignmentTypeKind);
    const savedPrompt = parsePromptConfig(input.gradingPromptConfigJson);
    const savedInstructions = savedPrompt.gradingInstructions?.trim() ?? '';
    const savedPreset = savedPrompt.instructionsPreset?.trim() ?? '';
    if (
      savedPreset === 'legacy_thesis_driven_essay' &&
      !savedInstructions
    ) {
      return {
        ...defaultConfig,
        promptConfig: {
          ...defaultConfig.promptConfig,
          gradingInstructions: '',
          instructionsPreset: savedPreset,
        },
        rubricIncomplete: false,
      };
    }
    if (savedInstructions) {
      return {
        ...defaultConfig,
        promptConfig: {
          ...defaultConfig.promptConfig,
          ...savedPrompt,
        },
        rubricIncomplete: false,
      };
    }
    return {
      ...defaultConfig,
      rubricIncomplete: false,
    };
  }

  return {
    source: 'assignment-type',
    scoringScale: parseScoringScale(input.scoringScaleJson),
    rubric,
    promptConfig: parsePromptConfig(input.gradingPromptConfigJson),
    outputSchema: parseOutputSchema(input.gradingOutputSchemaJson),
    calibrationNotes: input.gradingCalibrationNotes ?? null,
    rubricIncomplete: completeness === 'partial',
  };
}

function parseRelationship(value: unknown): ModuleRubricRelationship {
  return typeof value === 'string' && relationshipSet.has(value)
    ? (value as ModuleRubricRelationship)
    : 'not-applicable';
}

export function normalizeModuleRubricAlignment(
  rawAlignment: unknown,
  categories: Pick<RubricCategory, 'key'>[]
): ModuleRubricAlignment {
  const alignmentSource = isRecord(rawAlignment) ? rawAlignment : {};

  return categories.reduce<ModuleRubricAlignment>((alignment, category) => {
    alignment[category.key] = parseRelationship(alignmentSource[category.key]);
    return alignment;
  }, {});
}
