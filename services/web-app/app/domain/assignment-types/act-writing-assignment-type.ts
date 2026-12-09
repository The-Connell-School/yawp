import type {
  PromptConfigData,
  RubricData,
  ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';

/**
 * The ACT Writing Section (Brian, May 2026; rubric added Dec 9, 2026).
 *
 * The platform already treats `act_writing` as this type's identity (see the
 * site-license locked tiles). The production row had no kind and no rubric, so
 * the Grading Assistant fell back to the Thesis-Driven Essay rubric and a
 * percent. This is the default it gets instead: the four ACT domains, each
 * scored 1 to 6 the way one ACT reader scores it, reported as the 2 to 12
 * Writing score on a real ACT score report.
 *
 * Checked against ACT's own description of the test on Dec 9, 2026. The
 * Enhanced ACT (2025) did not change the Writing test: still optional, still
 * one 40-minute essay on an issue with three perspectives, still four domains
 * and a 2 to 12 score.
 */
export const ACT_WRITING_ASSIGNMENT_TYPE_KIND = 'act_writing';

export const ACT_WRITING_SCORING_SCALE: ScoringScaleData = {
  type: 'act_writing_2_12',
  minScore: 1,
  maxScore: 6,
  step: 1,
  compositeMin: 2,
  compositeMax: 12,
};

export const ACT_WRITING_RUBRIC: RubricData = {
  categories: [
    {
      key: 'ideas_and_analysis',
      label: 'Ideas and Analysis',
      weight: 0.25,
      description:
        'Takes a clear position on the issue and engages critically with the perspectives in the prompt. The essay shows how its own view relates to at least one of them, instead of only naming them.',
    },
    {
      key: 'development_and_support',
      label: 'Development and Support',
      weight: 0.25,
      description:
        'Explains and supports its ideas with reasoning and specific examples, and works through implications so the reader sees why the argument holds.',
    },
    {
      key: 'organization',
      label: 'Organization',
      weight: 0.25,
      description:
        'Arranges the essay with a clear purpose. Ideas follow a logical order, and transitions show how each part connects to the argument.',
    },
    {
      key: 'language_use_and_conventions',
      label: 'Language Use and Conventions',
      weight: 0.25,
      description:
        'Uses clear, precise words and varied sentences in a tone that suits the argument. Errors in grammar, usage, and mechanics do not get in the way of meaning.',
    },
  ],
};

const ACT_WRITING_GRADING_INSTRUCTIONS = `You are scoring a practice essay for the ACT Writing test. On test day, students get 40 minutes and one prompt: an issue and three perspectives on it. They write an argumentative essay that develops their own perspective and analyzes how it relates to at least one of the given perspectives. They may adopt one of the three or bring their own. The score never depends on which side they take.

Score each of the four domains from 1 to 6, the way one trained ACT reader would. The app turns the four scores into the 2 to 12 Writing score the ACT reports, so do not compute an overall score yourself.

Score each domain on its own. A clean five-paragraph shape does not raise Ideas and Analysis, and a few typos do not lower Development and Support.

Read the essay as a first draft written against the clock. Do not take points off for length alone, for a missing title, or for small errors that do not get in the reader's way. Examples can come from the student's own life, reading, school, or a well-built hypothetical. The ACT does not check facts, so judge whether an example is specific and relevant, not whether it can be verified.

LEVELS (use these for every domain)
6: Effective skill. A precise, nuanced position, with context that frames the issue. Concessions strengthen the writer's case. Every part serves the argument, and the prose is controlled and nearly error-free.
5: Well-developed skill. A precise position that weighs the other perspectives and answers the strongest objection. Reasoning goes past the obvious. Organization is purposeful, and word choice is precise.
4: Adequate skill. A clear position that engages at least one other perspective, with some critique, not just a mention. Reasons are explained with relevant examples. The organization is clear, transitions work, and errors rarely get in the way.
3: Some developing skill. A position exists but is general or hedged ("there are pros and cons"). Other perspectives are named or agreed with but not really analyzed. Support is thin or repeats itself. The structure is visible, but ideas do not build on one another. Language is basic or clunky.
2: Weak or inconsistent skill. The position is unclear or only loosely tied to the issue. Reasons are listed, not explained. The order is hard to follow, and errors sometimes block meaning.
1: Little or no skill. No position can be found, ideas are disconnected, or errors make the essay hard to understand.

WHAT EACH DOMAIN LOOKS AT
IDEAS AND ANALYSIS: the student's own position and how well they analyze the relationship between it and the given perspectives. Naming all three perspectives without responding to any of them is a 2 or 3.
DEVELOPMENT AND SUPPORT: reasons, specific examples, and explanation of why they matter. Claims that are restated instead of developed stay at 3 or below.
ORGANIZATION: an order with a purpose, paragraphs that each do a job, and transitions that show how ideas connect, not just "First," "Second," "In conclusion."
LANGUAGE USE AND CONVENTIONS: word choice, sentence variety, a tone that fits an argument, and control of grammar and mechanics. Judge the sentences, not the length of the essay.

CLOSE CALLS
When an essay truly sits between two levels in a domain, give the higher one, and use the comment to say what would make that level solid.

FEEDBACK
For each domain, write two or three sentences to the student: what earned the score, pointing to a specific sentence or move in the essay, and the one change that would raise it a level. In the overall comment, open with the strongest thing the essay does, then give the one highest-leverage next step for the next practice essay. Write in plain text. Never rewrite the student's sentences for them.`;

export const ACT_WRITING_PROMPT_CONFIG: PromptConfigData = {
  gradingInstructions: ACT_WRITING_GRADING_INSTRUCTIONS,
};

export const ACT_WRITING_CALIBRATION_NOTES =
  'ACT Writing: four domains scored 1 to 6 like one ACT reader; the app reports the 2 to 12 Writing score (rounded average, doubled).';
