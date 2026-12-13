/**
 * The planner's exit tickets in Brian's builder (Kevin, Dec 2: "make sure that
 * the lesson planner uses the exit ticket maker that's live").
 *
 * The live Exit Ticket builder (Brian, Nov 30, #1014) has two kinds of ticket:
 * a reflection (What I learned, Most interesting, or the teacher's own) and a
 * check for understanding (Explain a concept, Understand a text, or the
 * teacher's own), with "Is there a single correct answer?" and one box for the
 * answer or for notes on a strong one. The planner still writes its tickets in
 * the older shape (a focus, a topic, an answer type, lesson notes). Read as
 * they were, three things were lost on the way in:
 *
 * - an open question ("what do Nick's opening paragraphs reveal?") opened as
 *   having a single correct answer, with a note as the answer;
 * - a check's answer box held only the "must mention" line, not the answer;
 * - "ask a question" opened as "Explain a concept", and a "Still wondering"
 *   reflection as "What I learned".
 *
 * Here a planned ticket is turned into the builder's own draft, and the draft
 * into a ticket by the builder's own code, so the planner hands over exactly
 * what a teacher would have made in the builder.
 */
import {
  EXIT_TICKET_CONFIG_SCHEMA_VERSION,
  EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH,
  EXIT_TICKET_REFLECTION_PROMPT_OPTIONS,
  exitTicketRevisedDraftFromConfig,
  exitTicketRevisedDraftInput,
  parseExitTicketConfigInput,
  withExitTicketLengthLine,
  type ExitTicketConfig,
  type ExitTicketRevisedDraft,
} from '~/domain/assignment-types/exit-ticket';
import type { ExitTicketPrefill } from './exit-ticket-block';

/** What the live builder opens on for a ticket the planner wrote. */
export function plannedTicketDraft(config: ExitTicketConfig): ExitTicketRevisedDraft {
  const draft = exitTicketRevisedDraftFromConfig(config);
  if (config.mode === 'basic') {
    // "Still wondering" is no longer one of the builder's reflections: it
    // opens as the teacher's own prompt, in the planner's words.
    if (config.reflectionPrompt?.id === 'wondering' && !config.promptText) {
      const wondering = EXIT_TICKET_REFLECTION_PROMPT_OPTIONS.find((option) => option.id === 'wondering')?.prompt;
      if (wondering) {
        return { ...draft, reflectionPromptId: 'custom', reflectionPromptText: withExitTicketLengthLine(wondering, config.grading) };
      }
    }
    return draft;
  }
  if (config.promptVersion !== undefined) return draft;
  const single = config.singleCorrectAnswer ?? config.answerType === 'objective';
  return {
    ...draft,
    // The builder's two checks, or the teacher's own question for any other.
    focus: config.focus === 'understand-text' || config.focus === 'explain-concept' ? config.focus : 'custom',
    singleCorrectAnswer: single ? 'yes' : 'no',
    correctAnswer: config.correctAnswer || answerBox(config, single),
  };
}

/** The one box: the answer to a question that has one, or notes on a strong answer to one that does not. */
function answerBox(config: ExitTicketConfig, single: boolean): string {
  const notes = config.lessonNotes;
  if (!notes) return '';
  const main = notes.mainPoints?.trim() ?? '';
  const must = notes.mustMention?.trim() ?? '';
  const watch = notes.watchFor?.trim() ?? '';
  const lines = single
    ? [main, must && !main.includes(must) ? `Key point: ${must}` : '', watch ? `Watch for: ${watch}` : '']
    : [main ? `A strong answer: ${main}` : '', must ? `Must mention: ${must}` : '', watch ? `Watch for: ${watch}` : ''];
  const text = lines.filter(Boolean).join('\n');
  return text.length > EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH ? text.slice(0, EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH - 1).replace(/\s+\S*$/, '') + '…' : text;
}

/**
 * The ticket exactly as the live builder would save it: the same draft, the
 * same save. Null when the builder would refuse it (it is then handed over as
 * it was written).
 */
export function plannedTicketForBuilder(config: ExitTicketConfig, graded = false): ExitTicketConfig | null {
  const parsed = parseExitTicketConfigInput(exitTicketRevisedDraftInput(plannedTicketDraft(config), graded));
  return parsed.success ? parsed.config : null;
}

/** The ticket a planner link describes, as the planner wrote it. Null for a check with no topic. */
export function plannedConfigFromPrefill(planned: ExitTicketPrefill): ExitTicketConfig | null {
  if (planned.config) return planned.config;
  const notes = planned.lessonNotes ? { lessonNotes: planned.lessonNotes } : {};
  const grading = planned.grading ? { grading: planned.grading } : {};
  if (planned.mode === 'specific') {
    if (!planned.focus || !planned.topic.trim()) return null;
    return {
      schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
      mode: 'specific',
      focus: planned.focus,
      topic: planned.topic,
      answerType: planned.answerType ?? 'subjective',
      ...notes,
      ...grading,
    };
  }
  return {
    schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
    mode: 'basic',
    ...(planned.reflectionPrompt ? { reflectionPrompt: planned.reflectionPrompt } : {}),
    ...notes,
    ...grading,
  };
}
