/**
 * One class starter, two more on request (Kevin, Dec 9; behind
 * `lesson_planner_one_starter`). "I thought we always gave three... but I do
 * think it looks cleaner in this case just giving one." A lesson offers one
 * prompt, and the button under its card sends one of these messages, whose
 * answer is two other prompts of the same kind, each with Replace existing.
 */
import type { WritingExerciseKind } from './daily-pages-block';

export type MoreOptionsKind = WritingExerciseKind;

export const MORE_OPTIONS_LABEL = 'Show two more options';

const MESSAGES: Record<MoreOptionsKind, string> = {
  'class-starter': 'Show me two other class starter options',
  'daily-pages': 'Show me two other Short Response options',
};

/** What the button sends, as the teacher's next message. */
export function moreOptionsMessage(kind: MoreOptionsKind): string {
  return MESSAGES[kind];
}

/** Is this the message the button sent? */
export function asksForMoreOptions(message: string | null | undefined): boolean {
  if (!message) return false;
  const said = message.trim().replace(/[.!]+$/, '').toLowerCase();
  return Object.values(MESSAGES).some((text) => text.toLowerCase() === said);
}
