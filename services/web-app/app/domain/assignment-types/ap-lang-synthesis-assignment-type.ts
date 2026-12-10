import type {
  PromptConfigData,
  RubricData,
  ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';
import { AP_SIX_POINT_SCORING_TYPE } from '~/domain/grading/recorded-grade';
import { AP_LANG_SYNTHESIS_GRADING_INSTRUCTIONS } from '../../../../../packages/prisma/scripts/ap-lang-synthesis-text';

/**
 * AP Lang: Synthesis Essay (Brian, Dec 10, 2026). The type itself (steps and
 * Tutor text) is seeded from packages/prisma/scripts/ap-lang-synthesis-*.
 * This is how it grades: the College Board's additive 6-point rubric, one
 * standard for every student, reported as the AP score out of 6.
 */
export const AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND = 'ap_lang_synthesis';

/** New AP Lang assignments open at 6 points, so a 5 reads 5/6. */
export const AP_LANG_SYNTHESIS_DEFAULT_POINT_VALUE = 6;

export const AP_LANG_SYNTHESIS_SCORING_SCALE: ScoringScaleData = {
  type: AP_SIX_POINT_SCORING_TYPE,
  minScore: 0,
  maxScore: 6,
  step: 1,
};

export const AP_LANG_SYNTHESIS_RUBRIC: RubricData = {
  categories: [
    {
      key: 'thesis',
      label: 'Thesis',
      weight: 1,
      description:
        'Responds to the prompt with a thesis that presents a defensible position.',
      bands: [
        {
          min: 0,
          max: 0,
          label: 'Not earned',
          description:
            'No defensible thesis: restates the prompt, summarizes the issue without a claim, equivocates, states an obvious fact, or does not respond to the prompt.',
        },
        {
          min: 1,
          max: 1,
          label: 'Earned',
          description:
            'A defensible position on the question, in one sentence or a few close together, anywhere in the essay.',
        },
      ],
      grammarHighlighting: false,
    },
    {
      key: 'evidence_and_commentary',
      label: 'Evidence and Commentary',
      weight: 4,
      description:
        'Specific evidence from at least three sources supports a line of reasoning, and commentary explains how it does.',
      bands: [
        {
          min: 0,
          max: 0,
          label: '0',
          description:
            'Restates the thesis, repeats provided information, or references fewer than two sources.',
        },
        {
          min: 1,
          max: 1,
          label: '1',
          description:
            'Evidence from at least two sources, summarized, with no explanation of how it supports the argument.',
        },
        {
          min: 2,
          max: 2,
          label: '2',
          description:
            'Evidence from at least three sources and some explanation, but no line of reasoning, or a faulty one.',
        },
        {
          min: 3,
          max: 3,
          label: '3',
          description:
            'Specific evidence from at least three sources supports all claims in a line of reasoning; commentary explains how SOME of it supports the reasoning.',
        },
        {
          min: 4,
          max: 4,
          label: '4',
          description:
            'Specific evidence from at least three sources supports all claims in a line of reasoning; commentary CONSISTENTLY explains how it does.',
        },
      ],
      grammarHighlighting: false,
    },
    {
      key: 'sophistication',
      label: 'Sophistication',
      weight: 1,
      description:
        'Sophistication of thought or a complex understanding of the rhetorical situation, carried through the argument.',
      bands: [
        {
          min: 0,
          max: 0,
          label: 'Not earned',
          description:
            'Sweeping generalizations, only hinting at other arguments, language that does not serve the argument, or complexity in one place only.',
        },
        {
          min: 1,
          max: 1,
          label: 'Earned',
          description:
            'Complexity is part of the argument: tensions across sources explored, implications or limits drawn out, or rhetorical choices or a vivid style that consistently strengthen it.',
        },
      ],
      grammarHighlighting: false,
    },
  ],
};

export const AP_LANG_SYNTHESIS_PROMPT_CONFIG: PromptConfigData = {
  gradingInstructions: AP_LANG_SYNTHESIS_GRADING_INSTRUCTIONS,
};

export const AP_LANG_SYNTHESIS_CALIBRATION_NOTES =
  'AP Lang Synthesis: College Board 6-point rubric (Thesis 0-1, Evidence and Commentary 0-4, Sophistication 0-1), scored like one AP reader; the total is the sum, out of 6.';
