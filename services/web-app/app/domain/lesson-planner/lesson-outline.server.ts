/**
 * The outline first (Kevin, Dec 1: "popping up the outline first… and then
 * letting teachers click from the outline to the full thing"). While the
 * planner writes the whole lesson (about two minutes), a short second call
 * writes only its shape: the title, one line on what students do, and the steps
 * with their minutes, or a unit's days. It is shown about ten seconds in, and
 * the teacher opens the full lesson from it when it is ready.
 *
 * It is a preview, not the lesson: the lesson replaces it. Any failure, or an
 * outline later than the lesson, shows nothing.
 */
import { z } from 'zod';
import { readLenientJson } from './lenient-json';
import { cleanLessonTitle } from './lesson-title';

export type AskOutline = (system: string, prompt: string) => Promise<string>;

export type LessonOutline = {
  title: string;
  summary?: string;
  steps: Array<{ title: string; minutes?: number }>;
  /** A unit's days, not a lesson's steps. */
  unit?: boolean;
};

export const OUTLINE_SYSTEM = `You are a high school English department head. A teacher has asked for a lesson or a unit; another writer is building the full thing. Write only its shape, the way a teacher sketches a plan on a sticky note before writing it out.

- "title": a short title for the lesson or unit, at most 60 characters.
- "summary": one sentence on what students will do, at most 140 characters. Never what the work means.
- "steps": for a lesson, 4 to 8 steps in order, each with a short title (at most 50 characters) and its minutes, adding up to the period. The usual arc: an opening question on the topic, context or a short mini-lesson, the reading or the main work, a model then students try, writing, a close. For a unit, 5 to 15 days in order, each a short title, with no minutes.
- "unit": true for a unit, false for a lesson.
Answer with JSON only: {"title": "...", "summary": "...", "unit": false, "steps": [{"title": "...", "minutes": 5}]}`;

export const OUTLINE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    unit: { type: 'boolean' },
    steps: {
      type: 'array',
      items: { type: 'object', properties: { title: { type: 'string' }, minutes: { type: 'integer' } }, required: ['title'], additionalProperties: false },
    },
  },
  required: ['title', 'summary', 'unit', 'steps'],
  additionalProperties: false,
} as const;

const Answer = z.object({
  title: z.string().trim().min(1),
  summary: z.string().optional(),
  unit: z.boolean().optional(),
  steps: z.array(z.object({ title: z.string().trim().min(1), minutes: z.coerce.number().int().optional() })).min(2),
});

const cut = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).replace(/[\s,;:.]+$/, '')}…` : flat;
};

/** "Day 4: Chapter 3" → "Chapter 3". */
export function withoutDayLabel(title: string): string {
  return title.replace(/^\s*day\s+\d{1,2}\s*[:.—–-]\s*/i, '').trim() || title;
}

/** The model's answer as an outline, kept short; null when it is not one. */
export function readOutline(answer: string): LessonOutline | null {
  const read = readLenientJson(answer, Answer);
  if (!read) return null;
  const unit = Boolean(read.unit);
  return {
    title: cut(cleanLessonTitle(read.title), 70),
    ...(read.summary?.trim() ? { summary: cut(read.summary, 160) } : {}),
    unit,
    steps: read.steps.slice(0, unit ? 20 : 10).map((step) => ({
      // The card numbers the days itself: "Day 4: Day 4: Chapter 3" was shown once.
      title: cut(unit ? withoutDayLabel(step.title) : step.title, 60),
      ...(!unit && step.minutes && step.minutes > 0 && step.minutes <= 120 ? { minutes: step.minutes } : {}),
    })),
  };
}

/**
 * Whether this turn builds a lesson or a unit, so an outline is worth writing:
 * a request to teach, build or plan, or the answers to the question card. Not
 * a short follow-up ("now the handout").
 */
export function outlineWanted(message: string): boolean {
  const text = message.trim();
  if (/\bJust build it\b|\bIf they leave with one thing\b|^For [^.]{2,60}, \d+ minutes/i.test(text)) return true;
  if (text.split(/\s+/).length < 8) return false;
  return /\b(?:teach|build|plan|make|create|design|write)\b[^.]{0,80}\b(?:lesson|unit|day \d|close reading|seminar|class)\b|\b(?:lesson|unit) (?:on|for|about)\b/i.test(text);
}

/**
 * Whether this turn will take a while (Dec 2): a lesson or unit being built,
 * or a unit's day being built. A turn that first asks the question card is
 * back in seconds, as is a question or a short change, so those get no
 * loading screen unless they run long (see loading-screen.ts).
 */
export function turnLooksLong({ message, buildsDay, cardDue }: { message: string; buildsDay: boolean; cardDue: boolean }): boolean {
  if (cardDue) return false;
  return buildsDay || outlineWanted(message) || deckWanted(message);
}

/** A deck asked for: a minute or more of writing, even for a lesson already built. */
function deckWanted(message: string): boolean {
  return /\b(?:make|build|create|write|draft|redo|add|give|need|want)\b[^.?!]{0,60}\b(?:slide ?deck|slides|deck|powerpoint|presentation)\b/i.test(message);
}

/**
 * How long to hold the outline when the planner may ask its question card
 * first. The planner decides, and it sometimes builds at once (Dec 1 audit: a
 * "day 1 of a unit" lesson was built without the card, and showed no outline).
 * A card turn is over in 10 to 15 seconds, so an outline held to 20 seconds is
 * shown only when a lesson is really being written.
 */
export const OUTLINE_HOLD_WHEN_CARD_MS = 20_000;

export function outlineHoldMs({ cardDue }: { cardDue: boolean }): number {
  return cardDue ? OUTLINE_HOLD_WHEN_CARD_MS : 0;
}

/** The outline for this request, or null. Never throws. */
export async function outlineFor(request: string, ask: AskOutline | undefined): Promise<LessonOutline | null> {
  if (!ask) return null;
  try {
    return readOutline(await ask(OUTLINE_SYSTEM, `The teacher asked:\n${request.slice(0, 2_000)}`));
  } catch {
    return null;
  }
}
