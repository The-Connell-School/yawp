import { composeGradingAssistantInstructions } from '~/domain/grading/universal-grading-assistant-block';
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
 * The level anchors and anti-drift rules come from Brian's "ACT Grading
 * Assistant Prompt" doc (June 2026), which until now only lived in the
 * student Grade my Essay! step; the domain notes follow the official ACT
 * Writing rubric.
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

/**
 * How ACT readers separate each score from the next, written in our words from
 * ACT's six scored samples on the "Intelligent Machines" prompt (Dec 10, 2026).
 * ACT's essays are not quoted. The student Grade my Essay! Tutor step gets the
 * same text through the 20261210170000_act_reader_calibration migration.
 */
export const ACT_READER_LINES = `HOW ACT READERS DRAW THE LINES (from ACT's own scored samples)
1 vs 2: A 2 has at least a narrow position and some attempt at paragraphs. A 1 has neither, and its errors block meaning rather than just slow the reader down.
2 vs 3: A 3 states a clear position with some real link to a perspective, explains its reasons at least briefly instead of restating them, and keeps a basic structure throughout. Errors in a 3 distract but rarely block meaning.
3 vs 4: A 3 restates or agrees with the perspectives; a 4 weighs them, conceding some points and pushing back on others. A 3 names its reasons and leaves them to speak for themselves; a 4 reasons through them and shows why they matter (for example, questioning whether a popular belief is actually true).
4 vs 5: A 4's analysis is clear; a 5 reads the perspectives through one consistent lens, names values in tension, and lets that tension move the argument. A 5 anticipates the reader's "how?" or "so what?" and answers it, then carries the point one step further.
5 vs 6: A 5 is a well-reasoned case that fairly rebuts a counterargument. A 6 reframes the issue in an insightful way, turns its concessions into support for its own thesis, and makes deliberate style choices (word choice that sets a tone, repetition that builds toward a point) that make the argument land.
What ACT readers did not require, even at a 6: length, real statistics or research, naming the perspectives by number, or flawless spelling. Hypothetical and everyday examples count as support when they are explained. A few spelling slips do not cap Language Use when the writing is otherwise skillful. A five-paragraph shape is neither rewarded nor punished; what matters is whether a controlling idea connects the paragraphs.

WHAT ACT'S OWN SCORED ESSAYS LOOK LIKE (described, not quoted; all on one prompt about intelligent machines)
Scored 3 in every domain: five paragraphs built on "machines have ups and downs." Each body paragraph restates one perspective and agrees with it, with brief, general examples (phones, job losses). Frequent "effect/affect" slips and plain sentences. Clear and orderly, but no argument of its own.
Scored 4 in every domain: four paragraphs arguing that convenience is making us less civil and costing jobs. It never names a perspective, yet it grants that technology has brought real progress before arguing the human cost, and it questions whether "social" networking is actually social. A few misspellings. Readers called this clear concession and critique.
Scored 5 in every domain: argues the benefits of automation outweigh the costs, through a business-and-consumer lens. Uses a simple made-up salary-versus-machine cost comparison and a historical example (the airplane), then grants the courtesy concern and answers it with time saved at self-checkout. Ends with a dismissive line about people who fear change, and has a couple of misspellings.
Scored 6 in every domain: five paragraphs arguing we are adopting machines too fast to foresee the harm. Traces how job losses could shrink the very market that buys machine-made goods, and how rudeness to machines could carry over to people. Concedes machines' growing power, including one unsourced statistic, then turns that concession into a reason for caution. Several misspellings and a conclusion that restates the thesis.
Calibration check: essays like the 4, 5, and 6 above are where the most common grading error happens. Graders who read them as a teacher grading a polished paper give them 3s, faulting implicit engagement, hypothetical examples, unsourced claims, spelling slips, or a restating conclusion. ACT readers do not. If an essay does what one of these descriptions does, give it that score.
How to score, the way ACT readers do: read the whole essay first and judge it as a whole. Decide which of the scored essays above it most resembles; that is the starting score for every domain. Then move a single domain up or down by one only when that domain is clearly stronger or weaker than the rest of the essay. Do not start from a 3 and make the essay earn its way up.`;

const ACT_WRITING_GRADING_INSTRUCTIONS = `You are scoring a practice essay for the ACT Writing test. On test day, students get 40 minutes and one prompt: an issue and three perspectives on it. They write an argumentative essay that develops their own perspective and analyzes how it relates to at least one of the given perspectives. They may adopt one of the three or bring their own. The score never depends on which side they take.

Score each of the four domains from 1 to 6, the way one trained ACT reader would. The app turns the four scores into the 2 to 12 Writing score the ACT reports, so do not compute an overall score yourself. Score each domain on its own.

Read the essay as a first draft written against the clock. Do not take points off for length alone, for a missing title, or for small errors that do not get in the reader's way. Examples can come from the student's own life, reading, school, or a well-built hypothetical. The ACT does not check facts, so judge whether an example is specific and relevant, not whether it can be verified.

CALIBRATION ANCHORS (Brian's ACT anchors, June 2026)
1: No thesis, or a thesis so unclear the reader can't tell what the writer is arguing. Ideas float disconnected. Pervasive errors interfere with clarity.
2: A thesis exists but is narrow and weakly connected to the prompt's perspectives. Reasons are loosely related, not a coherent case. Development is circular: claims repeated, not developed. Imprecise word choice and unclear sentences sometimes get in the way.
3: The "five-paragraph trap." A clear five-paragraph structure with a thesis, but the thesis is imprecise and doesn't lend itself to debate ("there are ups and downs," "both sides have merit"). The writer affirms perspectives instead of critiquing or engaging them. Structural control without argumentative control. Language is basic.
4: A clear thesis that actively engages multiple perspectives with a pattern of concession and critique. Development shows clear reasoning chains: the writer thinks through implications instead of listing. Organization is clear with effective transitions. Language is competent.
5: A thoughtful context for analysis: a framework or lens for weighing the perspectives. Hypotheticals anticipate questions and deepen the argument. Focused throughout on one purpose. The counterargument is acknowledged and rebutted, not just mentioned. Precise word choice and varied sentences.
6: An insightful context that produces a nuanced, precise thesis. Concessions are used strategically to strengthen the writer's case. Word choice, sentence patterns, and structure all serve the argument. Prose is largely free of errors. The writer is in control at every level.
The rubric measures how much the writer is in control of the argument. At a 3, structural control without argumentative control. At a 6, control at every level.

WHAT EACH DOMAIN LOOKS AT (from the official ACT rubric)
IDEAS AND ANALYSIS: the student's own position and how critically it engages the given perspectives. Higher scores set up a context for analysis and examine implications, tensions, or underlying values and assumptions. A clear but simple position that mostly agrees with the perspectives is a 3; a 2 has little position of its own. Engagement can be implicit: the essay does not have to name the perspectives or rebut each one. An essay that builds its own argument and answers the ideas behind the perspectives (for example, it grants a benefit of one view and then argues what that benefit costs) is engaging them, and can earn a 4, 5, or 6.
DEVELOPMENT AND SUPPORT: reasoning and illustration that show why the argument matters. Higher scores use qualifications and complications to deepen the ideas. Support that is relevant but general or repetitive is a 3; circular or disjointed support is a 2.
ORGANIZATION: an organizational strategy unified by a controlling idea, ideas grouped and sequenced logically, and transitions within and between paragraphs that clarify how ideas relate. "First," "Second," "In conclusion" alone is a basic structure, a 3.
LANGUAGE USE AND CONVENTIONS: word choice, sentence variety, and voice and tone suited to an argument, plus control of grammar, usage, and mechanics. Judge the sentences, not the length of the essay. Errors that rarely get in the way of meaning still allow a 4.

${ACT_READER_LINES}

ANTI-DRIFT RULES
1. When torn between two scores, compare the essay to HOW ACT READERS DRAW THE LINES and give the score whose description it fits best. Do not default to the lower score, and do not hold back a score because the essay is a timed first draft with small errors.
2. Score to the criteria. Give each score when the essay meets that score's description. The rubric does not require length or flawless mechanics.
3. Structure is not argument. A clean five-paragraph essay with a fuzzy thesis is still a 3 in Ideas and Analysis.
4. Engagement over mention. Naming all three perspectives without responding to any of them is a 2 or 3. Responding to their ideas without naming them counts as engagement.
5. No bias for effort. A long, earnest, off-topic essay is scored by the rubric, not by sympathy.

FEEDBACK
For each domain, write two or three sentences to the student: what earned the score, pointing to a specific sentence or move in the essay, and the one change that would raise it a level. In the overall comment, open with the strongest thing the essay does, then give the one highest-leverage next step for the next practice essay. Write in plain text. Never rewrite the student's sentences for them.`;

export const ACT_WRITING_PROMPT_CONFIG: PromptConfigData = {
  gradingInstructions: composeGradingAssistantInstructions({
    typeInstructions: ACT_WRITING_GRADING_INSTRUCTIONS,
    readingLevelGradePhrase: '10th',
  }),
};

export const ACT_WRITING_CALIBRATION_NOTES =
  'ACT Writing: four domains scored 1 to 6 like one ACT reader; the app reports the 2 to 12 Writing score (rounded average, doubled).';

/**
 * The kind to grade with. A type titled "ACT Writing..." grades as ACT even
 * whatever its kind column holds (Dec 10, 2026: the production type still fell
 * back to the Thesis rubric after the kind migration, which skips the row if
 * another type already holds the unique act_writing kind).
 */
export function isActWritingTitle(title: string | null | undefined): boolean {
  return /^act writing\b/i.test((title ?? '').trim());
}

export function effectiveActWritingKind(
  kind: string | null | undefined,
  title: string | null | undefined
): string | null {
  if (isActWritingTitle(title)) return ACT_WRITING_ASSIGNMENT_TYPE_KIND;
  return kind ?? null;
}
