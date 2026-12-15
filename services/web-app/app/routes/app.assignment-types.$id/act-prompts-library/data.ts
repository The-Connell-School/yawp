/**
 * The ACT Writing prompt library: original prompts in the ACT format (an
 * issue, three perspectives, and the essay task). See README.md for why the
 * corpus holds originals and links to ACT's own sample instead of copying it.
 */

export type ActPrompt = {
  /** Stable id, `ACT-NNN`. */
  id: string;
  title: string;
  /** The short paragraph that frames the issue. */
  issue: string;
  /** Exactly three, in order: Perspective One, Two, and Three. */
  perspectives: string[];
  /** Completes "Write a unified, coherent essay about ...". */
  essayTopic: string;
  themes: string[];
};

/** ACT's own sample prompt and scored essays, linked rather than copied. */
export const ACT_OFFICIAL_SAMPLE_URL =
  'https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/writing-sample-essays.html';

const PERSPECTIVE_LABELS = ['One', 'Two', 'Three'] as const;

const ESSAY_TASK_POINTS = [
  'clearly state your own perspective on the issue and analyze how it relates to at least one other perspective',
  'develop and support your ideas with reasoning and examples',
  'organize your ideas clearly and logically',
  'communicate your ideas effectively in standard written English',
] as const;

/**
 * The whole prompt as students see it, in the order the test prints it. This
 * is the text handed to the Assignment Builder.
 */
export function actPromptText(prompt: ActPrompt): string {
  // The title goes in the builder's Title field, so the text starts with the issue.
  return [
    prompt.issue,
    `Read and think carefully about these perspectives. Each offers a different way of thinking about ${prompt.essayTopic}.`,
    ...prompt.perspectives.map(
      (text, index) => `Perspective ${PERSPECTIVE_LABELS[index]}: ${text}`
    ),
    `Essay Task: Write a unified, coherent essay about ${prompt.essayTopic}. In your essay, be sure to:`,
    ESSAY_TASK_POINTS.map((point) => `- ${point}`).join('\n'),
    'Your perspective may agree fully with any of those given, agree in part, or be completely different.',
  ].join('\n\n');
}
