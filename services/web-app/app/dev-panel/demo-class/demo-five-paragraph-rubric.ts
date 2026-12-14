/**
 * The 5-Paragraph Essay rubric as it runs on production (Brian, Dec 14 2026):
 * four categories worth 100 points, each landing at one of four levels.
 * Production's copy was built by hand in the admin, after the Aug 2026
 * prod-fidelity export, so demo never received it and kept grading the
 * 5-Paragraph Essay on the Thesis-Driven Essay fallback. Transcribed from
 * "Yawp 5-Paragraph Essay Student Rubric.docx", the student copy offered on
 * the live assignment page.
 *
 * The grading instructions are production's 5-Paragraph instructions as
 * Brian pasted them (Dec 14 2026; reading level raised to an 8th grade
 * start that scales, per Brian), under the universal Grading Assistant
 * block (tone, teacher has the final word, boundaries) that heads every
 * Yawp! type's instructions. Production's own copy may not carry that block
 * yet; Brian is confirming with Bryant.
 *
 * Demo and local dev only: seed-demo-class writes it.
 */

import { EXIT_TICKET_UNIVERSAL_BLOCK as UNIVERSAL_GRADING_ASSISTANT_BLOCK } from '../../domain/assignment-types/exit-ticket-grading-assistant';

const LEVELS = {
  excellent: { min: 90, max: 100, label: 'Excellent' },
  good: { min: 80, max: 89, label: 'Good' },
  needsMore: { min: 70, max: 79, label: 'Needs more' },
  notPresent: { min: 0, max: 69, label: 'Not present' },
} as const;

function bands(descriptions: {
  excellent: string;
  good: string;
  needsMore: string;
  notPresent: string;
}) {
  return [
    { ...LEVELS.excellent, description: descriptions.excellent },
    { ...LEVELS.good, description: descriptions.good },
    { ...LEVELS.needsMore, description: descriptions.needsMore },
    { ...LEVELS.notPresent, description: descriptions.notPresent },
  ];
}

export const DEMO_FIVE_PARAGRAPH_SCORING_SCALE = {
  type: 'weighted_percent',
  minScore: 0,
  maxScore: 100,
  step: 1,
} as const;

export const DEMO_FIVE_PARAGRAPH_RUBRIC = {
  categories: [
    {
      key: 'thesis_and_focus',
      label: 'Thesis and Focus',
      weight: 0.2,
      description:
        'Does the essay have one clear main idea, and does it stick to it? The three points can be single words or longer phrases, as long as they are clear and specific. A long thesis is fine if it stays clear. Parallel points are easier to follow.',
      grammarHighlighting: false,
      bands: bands({
        excellent:
          'The thesis is one clear sentence that takes a position on the question and names three different, specific points. The whole essay stays on that thesis.',
        good: 'The thesis has a clear position and three points, but one point is vague or overlaps with another. Or the essay drifts off topic once.',
        needsMore:
          'The thesis has a position but fewer than three points, or the points are vague or repeat each other. The essay drifts.',
        notPresent: 'There is no clear position or thesis yet.',
      }),
    },
    {
      key: 'support_and_explanation',
      label: 'Support and Explanation',
      weight: 0.35,
      description:
        'Does the student prove each point with a specific detail and explain how it proves it? This is the biggest category. If the prompt is about a text, evidence should come from that text; for an opinion question, examples, facts, observations, and personal experience all count. A complete body paragraph has a topic sentence, a concrete detail, two sentences of commentary, and a concluding sentence. More details or more commentary are welcome.',
      grammarHighlighting: false,
      bands: bands({
        excellent:
          'Each body paragraph gives a specific, concrete detail (an example, fact, experience, or quote from the text) and at least two sentences of commentary: the student explaining, in their own words, how the detail supports the point.',
        good: 'Each body paragraph has evidence and some explanation, but one detail is general or one explanation is thin.',
        needsMore:
          "Most of the evidence is general, or it isn't explained, or a body paragraph has no support.",
        notPresent: 'There is little or no evidence.',
      }),
    },
    {
      key: 'organization',
      label: 'Organization',
      weight: 0.25,
      description:
        'Are all five paragraphs there, in order, and connected? The conclusion should restate the thesis in new words; copying it word for word keeps this category at Good. A short summary of the three points in the conclusion is fine but not required. Transition sentences can go at the start of a body paragraph or at the end of the paragraph before it.',
      grammarHighlighting: false,
      bands: bands({
        excellent:
          'Introduction: a hook, some background, and the thesis as the last sentence. Body paragraphs: each one opens with a topic sentence, covers one point, and follows the order of the thesis. Transitions connect the paragraphs. Conclusion: restates the thesis in fresh words, explains why it matters, and ends with a strong closing sentence.',
        good: 'All five paragraphs are there and in order, with one weak spot: a missing hook, a weak transition, or a conclusion that repeats the thesis word for word.',
        needsMore:
          'A paragraph is missing or out of order, topic sentences are unclear, or the conclusion is missing a restated thesis or a closing sentence.',
        notPresent: 'There is no clear structure yet.',
      }),
    },
    {
      key: 'conventions',
      label: 'Conventions',
      weight: 0.2,
      description:
        'Can the reader move through the essay without tripping over errors? Spelling and grammar count only in this category.',
      grammarHighlighting: true,
      bands: bands({
        excellent:
          "Very few errors in spelling, capitalization, punctuation, and sentences. Nothing gets in the reader's way.",
        good: 'Some errors, but the essay is easy to read.',
        needsMore:
          'Errors come often enough that the reader sometimes has to slow down or reread.',
        notPresent: 'Errors make the essay hard to understand.',
      }),
    },
  ],
} as const;

/**
 * Brian (Dec 14 2026): feedback starts at a set reading level per type and
 * scales to the writing on the page; wording only, never the score. This is
 * the universal block's new section; the 5-Paragraph start is 8th grade.
 */
export const UNIVERSAL_READING_LEVEL_SECTION = `READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.`;

const FIVE_PARAGRAPH_ASSIGNMENT_INSTRUCTIONS = `5-PARAGRAPH ESSAY: ASSIGNMENT INSTRUCTIONS

You are grading a five-paragraph essay written by a middle school student, grades 6 to 8. Use the rubric's four categories and four bands. Score what the student actually wrote, at a middle school standard, not a high school or college one. A middle schooler's Excellent is clear, specific, and organized, not sophisticated.

Read the teacher's prompt and any attached text first. If the prompt is about a text, evidence should come from that text. If it's an opinion question, examples, facts, observations, and the student's own experience all count.

How to score:
Find the thesis first. Then check each body paragraph against its point in the thesis.
Judge each category on its own. A student with many spelling errors can still earn Excellent in Support and Explanation.
Score inside the band, and be discerning at the top. Excellent is 90 to 100 percent. Give 100 only when the work meets every part of the Excellent description and there is nothing left to improve. When a category is clearly better than Good but not perfect, score it from 90 to 99, and make the next step in your feedback the thing that kept it from full credit. Place scores inside Good (80 to 89), Needs more (70 to 79), and Not present (0 to 69) the same way.
The conclusion should restate the thesis in new words. A conclusion that copies the thesis word for word caps Organization at Good. A short summary of the three points is fine; don't require one, and don't take off for it.
Grammar and spelling count only in Conventions.
A transition can come at the start of a body paragraph, at the end of the one before, or both. All three are correct. Never take off for where a transition is.
Single-word points can earn Excellent in Thesis and Focus when they are clear and specific. Never mark down a long thesis that stays clear. When a student writes the three points as phrases or full ideas in parallel form, name that strength in the feedback.
A body paragraph with a topic sentence, a concrete detail, two sentences of commentary, and a concluding sentence is complete. Extra details or commentary are fine. Use the same names for these parts that the teacher's prompt uses (for example, evidence instead of concrete detail, or analysis instead of commentary).
If the essay has fewer than five paragraphs, score what's there and say plainly what's missing.

How to write feedback (the student reads it):
Write to the student, in plain words. Start at about an 8th grade reading level, and adjust up or down to the writing on the page.
For each category, write two sentences: one specific thing that works, quoting a few of the student's words, and one specific next step.
End with an overall comment of two or three sentences: the biggest strength of the essay and the one change that would improve it most.
Be honest and kind. Don't call ordinary work amazing. Never rewrite the student's sentences.
For Conventions, name the two or three most common kinds of errors and give one example of each from the essay.`;

export const DEMO_FIVE_PARAGRAPH_PROMPT_CONFIG = {
  gradingInstructions: `${UNIVERSAL_GRADING_ASSISTANT_BLOCK.trim()}\n\n${UNIVERSAL_READING_LEVEL_SECTION}\n\n${FIVE_PARAGRAPH_ASSIGNMENT_INSTRUCTIONS}`,
} as const;

export const DEMO_FIVE_PARAGRAPH_CALIBRATION_NOTES =
  'The 5-Paragraph Essay rubric from production: Thesis and Focus 20, Support and Explanation 35, Organization 25, Conventions 20. Levels: Excellent 90-100%, Good 80-89%, Needs more 70-79%, Not present below 70%.';

/** Category keys of the Thesis-Driven Essay fallback the bundle seed wrote. */
export const THESIS_FALLBACK_CATEGORY_KEY = 'thesis_and_content';
