import { composeGradingAssistantInstructions } from '~/domain/grading/universal-grading-assistant-block';
import type {
  PromptConfigData,
  RubricCategory,
  RubricData,
  ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';
import { ACAP_TDW_GRADING } from '../../../../../packages/prisma/scripts/acap-tdw/grading';
import type {
  AcapTdwGrading,
  AcapTdwGradingKey,
} from '../../../../../packages/prisma/scripts/acap-tdw/types';
import { ACAP_TDW_ASSIGNMENT_TYPE_KINDS } from './acap-tdw-kinds';

/**
 * How the ACAP Text-Dependent Writing types grade (Brian, Dec 18, 2026). The
 * types themselves (steps and Tutor text) are seeded from
 * packages/prisma/scripts/acap-tdw/.
 *
 * The score is the state's: Purpose/Organization 0 to 4, Evidence/Elaboration
 * (Development/Elaboration for narrative) 0 to 4, Conventions 0 to 2. Each
 * category's bands are its score points, labeled with the number only (no
 * tier words, Brian). Weighted 40/40/20, the band-scored percentage is exactly
 * the student's raw points out of 10, so a 4-3-2 essay on a 10-point
 * assignment reads 9/10. New assignments open at 10 points to match.
 */
export { ACAP_TDW_DEFAULT_POINT_VALUE, isAcapTdwAssignmentTypeKind } from './acap-tdw-kinds';

export const ACAP_TDW_SCORING_SCALE: ScoringScaleData = {
  // The bands govern the score; this range is only the fallback for a
  // category without bands.
  type: 'weighted_percent',
  minScore: 0,
  maxScore: 4,
  step: 1,
};

/** The universal block's WHAT YOU CAN SEE line says "only the document"; this type also reads the prompt. */
const WHAT_YOU_CAN_SEE_HERE =
  'WHAT YOU CAN SEE IN THIS ASSIGNMENT. You also see the assignment prompt, which holds the passage (or passages) and the writing task. Read it before you score.';

const TYPE_BODY_START = 'ACAP TEXT-DEPENDENT WRITING';

/** Part 4 of the pack without its own copy of the universal block, which the app adds. */
export function acapTdwGradingBody(pack: AcapTdwGrading): string {
  const start = pack.gradingAssistant.indexOf(TYPE_BODY_START);
  if (start < 0) throw new Error('acap_tdw_grading_body_missing');
  return pack.gradingAssistant.slice(start).trim();
}

function categoryKey(label: string) {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function acapTdwRubric(pack: AcapTdwGrading): RubricData {
  return {
    categories: pack.rubric.map((category): RubricCategory => {
      const bands = [];
      for (let score = 0; score <= category.maxScore; score += 1) {
        const description = category.scorePoints[score];
        if (!description) throw new Error(`acap_tdw_missing_score_point_${score}`);
        bands.push({ min: score, max: score, label: `${score}`, description });
      }
      return {
        key: categoryKey(category.label),
        label: category.label,
        weight: category.weight,
        description: category.description,
        bands,
        grammarHighlighting: category.grammarHighlighting,
      };
    }),
  };
}

export function acapTdwPromptConfig(pack: AcapTdwGrading): PromptConfigData {
  return {
    gradingInstructions: composeGradingAssistantInstructions({
      typeInstructions: `${WHAT_YOU_CAN_SEE_HERE}\n\n${acapTdwGradingBody(pack)}`,
      readingLevelGradePhrase: '6th to 7th',
    }),
  };
}

/** The pack a kind grades with: a practice test grades like its scaffolded type. */
export function acapTdwGradingKeyForKind(kind: string): AcapTdwGradingKey {
  const key = kind.replace(/^acap_(tdw|practice)_/, '');
  if (!(key in ACAP_TDW_GRADING)) throw new Error(`acap_tdw_unknown_kind_${kind}`);
  return key as AcapTdwGradingKey;
}

const ACAP_TDW_TITLES: Record<AcapTdwGradingKey, string> = {
  argument_g6: 'Argument, Grade 6',
  argument_g7: 'Argument, Grade 7',
  argument_g8: 'Argument, Grade 8',
  informative: 'Informative',
  narrative: 'Narrative',
};

export function acapTdwTitleForKind(kind: string): string {
  const prefix = kind.startsWith('acap_practice_') ? 'ACAP Practice Test' : 'ACAP TDW';
  return `${prefix}: ${ACAP_TDW_TITLES[acapTdwGradingKeyForKind(kind)]}`;
}

export const ACAP_TDW_CALIBRATION_NOTES =
  'ACAP TDW: the state 4-4-2 rubric (Purpose/Organization 0-4, Evidence or Development/Elaboration 0-4, Conventions 0-2), whole score points, raw points out of 10.';

/** One rubric config per ACAP kind, for the code-default rubric map. */
export function acapTdwRubricConfigs() {
  return ACAP_TDW_ASSIGNMENT_TYPE_KINDS.map((kind) => {
    const grading = ACAP_TDW_GRADING[acapTdwGradingKeyForKind(kind)];
    return {
      kind,
      title: acapTdwTitleForKind(kind),
      rubric: acapTdwRubric(grading),
      promptConfig: acapTdwPromptConfig(grading),
    };
  });
}
