import type {
  PromptConfigData,
  RubricData,
  ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';
import { AP_LANG_ARGUMENT_GRADING_INSTRUCTIONS } from '../../../../../packages/prisma/scripts/ap-lang-argument-text';
import { AP_LANG_RHETORICAL_ANALYSIS_GRADING_INSTRUCTIONS } from '../../../../../packages/prisma/scripts/ap-lang-rhetorical-analysis-text';
import {
  AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_SYNTHESIS_SCORING_SCALE,
} from './ap-lang-synthesis-assignment-type';

/**
 * AP Lang: Rhetorical Analysis Essay and AP Lang: Argument Essay (Brian,
 * Dec 10, 2026). The types themselves (steps and Tutor text) are seeded from
 * packages/prisma/scripts/ap-lang-*. Both grade like Synthesis: the College
 * Board's additive 6-point rubric, one standard for every student, reported
 * as the AP score out of 6.
 */
export const AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND =
  'ap_lang_rhetorical_analysis';
export const AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND = 'ap_lang_argument';

/** The three AP Lang practice kinds, in the order teachers see them. */
export const AP_LANG_ASSIGNMENT_TYPE_KINDS = [
  AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND,
] as const;

export function isApLangAssignmentTypeKind(
  kind: string | null | undefined
): boolean {
  return !!kind && (AP_LANG_ASSIGNMENT_TYPE_KINDS as readonly string[]).includes(kind);
}

/** Every AP Lang assignment opens at 6 points, so a 5 reads 5/6. */
export const AP_LANG_DEFAULT_POINT_VALUE = 6;

/** Same AP 6-point scale as Synthesis. */
export const AP_LANG_RHETORICAL_ANALYSIS_SCORING_SCALE: ScoringScaleData =
  AP_LANG_SYNTHESIS_SCORING_SCALE;
export const AP_LANG_ARGUMENT_SCORING_SCALE: ScoringScaleData =
  AP_LANG_SYNTHESIS_SCORING_SCALE;

function band(min: number, label: string, description: string) {
  return { min, max: min, label, description };
}

export const AP_LANG_RHETORICAL_ANALYSIS_RUBRIC: RubricData = {
  categories: [
    {
      key: 'thesis',
      label: 'Thesis',
      weight: 1,
      description:
        "Responds to the prompt with a thesis that analyzes the writer's rhetorical choices.",
      bands: [
        band(
          0,
          'Not earned',
          "No defensible thesis: restates the prompt, summarizes the passage, makes a claim that is not about the writer's choices, or does not respond to the prompt."
        ),
        band(
          1,
          'Earned',
          "A defensible claim about how the writer's choices serve the writer's purpose, in one sentence or a few close together, anywhere in the essay."
        ),
      ],
      grammarHighlighting: false,
    },
    {
      key: 'evidence_and_commentary',
      label: 'Evidence and Commentary',
      weight: 4,
      description:
        "Specific evidence from the passage supports a line of reasoning, and commentary explains how the writer's choices work.",
      bands: [
        band(0, '0', 'Restates the thesis or repeats the passage.'),
        band(
          1,
          '1',
          'Mostly general evidence, summarized, with no explanation of how it supports the argument.'
        ),
        band(
          2,
          '2',
          'Some specific evidence and some explanation, but no line of reasoning, or commentary that only names devices or restates the evidence.'
        ),
        band(
          3,
          '3',
          'Specific evidence supports every claim in a line of reasoning; commentary explains SOME of it and at least one rhetorical choice.'
        ),
        band(
          4,
          '4',
          "Specific evidence supports every claim in a line of reasoning; commentary CONSISTENTLY explains it and explains how MULTIPLE choices serve the writer's purpose."
        ),
      ],
      grammarHighlighting: false,
    },
    {
      key: 'sophistication',
      label: 'Sophistication',
      weight: 1,
      description:
        'A complex understanding of the rhetorical situation, carried through the essay.',
      bands: [
        band(
          0,
          'Not earned',
          'Sweeping generalizations, choices examined one by one with no relationship between them, an oversimplified reading, or vocabulary that adds nothing.'
        ),
        band(
          1,
          'Earned',
          "Explains why the choices matter given the situation, or what a tension or complexity in the passage does, or a consistently vivid and persuasive style."
        ),
      ],
      grammarHighlighting: false,
    },
  ],
};

export const AP_LANG_ARGUMENT_RUBRIC: RubricData = {
  categories: [
    {
      key: 'thesis',
      label: 'Thesis',
      weight: 1,
      description:
        'Responds to the prompt with a thesis that presents a defensible position.',
      bands: [
        band(
          0,
          'Not earned',
          'No defensible thesis: restates the prompt, equivocates without a position, states an obvious fact, or does not respond to the prompt.'
        ),
        band(
          1,
          'Earned',
          'A defensible position on the question, in one sentence or a few close together, anywhere in the essay.'
        ),
      ],
      grammarHighlighting: false,
    },
    {
      key: 'evidence_and_commentary',
      label: 'Evidence and Commentary',
      weight: 4,
      description:
        "Specific evidence from the student's own knowledge supports a line of reasoning, and commentary explains how it does.",
      bands: [
        band(0, '0', 'Restates the thesis or repeats provided information.'),
        band(
          1,
          '1',
          'Mostly general evidence, often hypothetical, with little or no explanation of how it supports the argument.'
        ),
        band(
          2,
          '2',
          'Some specific evidence and some explanation, but no line of reasoning, or a faulty one.'
        ),
        band(
          3,
          '3',
          'Specific evidence supports every claim in a line of reasoning; commentary explains how SOME of it supports the reasoning.'
        ),
        band(
          4,
          '4',
          'Specific evidence supports every claim in a line of reasoning; commentary CONSISTENTLY explains how it does.'
        ),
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
        band(
          0,
          'Not earned',
          'Sweeping generalizations, only hinting at other views, language that does not serve the argument, or complexity in one place only.'
        ),
        band(
          1,
          'Earned',
          'Complexity is part of the argument: tensions or limits explored, the argument set in a broader context, or a consistently vivid and persuasive style.'
        ),
      ],
      grammarHighlighting: false,
    },
  ],
};

export const AP_LANG_RHETORICAL_ANALYSIS_PROMPT_CONFIG: PromptConfigData = {
  gradingInstructions: AP_LANG_RHETORICAL_ANALYSIS_GRADING_INSTRUCTIONS,
};
export const AP_LANG_ARGUMENT_PROMPT_CONFIG: PromptConfigData = {
  gradingInstructions: AP_LANG_ARGUMENT_GRADING_INSTRUCTIONS,
};

export const AP_LANG_RHETORICAL_ANALYSIS_CALIBRATION_NOTES =
  'AP Lang Rhetorical Analysis: College Board 6-point rubric (Thesis 0-1, Evidence and Commentary 0-4, Sophistication 0-1), scored like one AP reader; the total is the sum, out of 6.';
export const AP_LANG_ARGUMENT_CALIBRATION_NOTES =
  'AP Lang Argument: College Board 6-point rubric (Thesis 0-1, Evidence and Commentary 0-4, Sophistication 0-1), scored like one AP reader; the total is the sum, out of 6.';
