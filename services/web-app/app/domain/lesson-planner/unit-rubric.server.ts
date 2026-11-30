/**
 * A unit is built backward (S8), checked in code. In the Nov 29 units no map
 * had a rubric, and each graded a skill it never taught: integrated
 * quotations checked on Day 12 and taught on Day 13 (Of Mice and Men), a
 * counterargument required and never taught (Douglass), an arguable claim
 * taught after students drafted (poetry).
 *
 * A map without a rubric gets one: a short model call reads the days and
 * writes three to five criteria for the final piece, each with the day that
 * teaches it, or none when no day does. Then code says which criteria are
 * not taught before students draft, in one line after the board, for the
 * teacher to fix before building.
 */
import { z } from 'zod';
import { readLenientJson } from './lenient-json';

export type AskRubric = (system: string, prompt: string) => Promise<string>;
export type Criterion = { criterion: string; taughtOn?: number };

const UNIT = /```yawp-unit\n([\s\S]*?)```/;

type Day = { day?: unknown; title?: unknown; objective?: unknown; students?: unknown; check?: unknown };
type Map = { endsWith?: unknown; rubric?: unknown; days?: Day[] };

function mapOf(reply: string): { match: RegExpExecArray; map: Map } | null {
  const match = UNIT.exec(reply);
  if (!match) return null;
  try {
    const map = JSON.parse(match[1]!) as Map;
    return Array.isArray(map?.days) ? { match, map } : null;
  } catch {
    return null;
  }
}

/** A unit map with no rubric. */
export function needsRubric(reply: string): boolean {
  const found = mapOf(reply);
  return Boolean(found && !(Array.isArray(found.map.rubric) && found.map.rubric.length));
}

export const RUBRIC_SYSTEM = `You read a high school English unit map and write the short rubric its final piece is graded on.

- Three to five criteria, each one line in students' words, about the skills the final piece shows ("An arguable claim about the novel", "Quotations woven into your own sentences", "Analysis that explains how the words work", "A counterclaim answered"). Never a theme, never "grammar and mechanics" alone.
- For each, "taughtOn": the number of the first day whose objective or activities actually teach that skill (a model, practice), as the map says. If no day teaches it, give 0. Do not guess: a day that only drafts, revises or discusses the book does not teach a writing skill.
Answer with JSON only: {"rubric": [{"criterion": "...", "taughtOn": 9}]}`;

export const RUBRIC_SCHEMA = {
  type: 'object',
  properties: {
    rubric: {
      type: 'array',
      items: {
        type: 'object',
        properties: { criterion: { type: 'string' }, taughtOn: { type: 'integer' } },
        required: ['criterion', 'taughtOn'],
        additionalProperties: false,
      },
    },
  },
  required: ['rubric'],
  additionalProperties: false,
} as const;

const Answer = z.object({ rubric: z.array(z.object({ criterion: z.string().trim().min(1), taughtOn: z.coerce.number().int().optional() })).min(1) });

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** The map, for the model: what it ends with, and each day in a line. */
export function rubricPrompt(reply: string): string {
  const found = mapOf(reply);
  if (!found) return '';
  const days = (found.map.days ?? []).map((day) => `Day ${String(day.day)}: ${text(day.title)}. Objective: ${text(day.objective)}. Students: ${text(day.students)}${day.check ? ` Check: ${text(day.check)}` : ''}`);
  return `The unit ends with: ${text(found.map.endsWith) || 'a final piece of writing'}\n\n${days.join('\n')}`.slice(0, 12_000);
}

/** The model's rubric, kept to what the map can hold: three to five criteria, each taught on a real day or on none. */
export function readRubric(answer: string, dayCount: number): Criterion[] | null {
  const read = readLenientJson(answer, Answer);
  if (!read || read.rubric.length < 2) return null;
  return read.rubric.slice(0, 5).map((item) => {
    const criterion = item.criterion.replace(/\s+/g, ' ').slice(0, 200);
    return item.taughtOn && item.taughtOn >= 1 && item.taughtOn <= dayCount ? { criterion, taughtOn: item.taughtOn } : { criterion };
  });
}

/** The rubric written for a map that has none; null when it has one, or none could be had. */
export async function rubricFor(reply: string, ask: AskRubric | undefined): Promise<Criterion[] | null> {
  if (!ask || !needsRubric(reply)) return null;
  try {
    return readRubric(await ask(RUBRIC_SYSTEM, rubricPrompt(reply)), mapOf(reply)!.map.days!.length);
  } catch {
    return null;
  }
}

/** The map with its rubric written in. */
export function withRubric(reply: string, rubric: Criterion[] | null): string {
  const found = mapOf(reply);
  if (!rubric || !found || !needsRubric(reply)) return reply;
  const { days, ...rest } = found.map;
  return reply.replace(found.match[0], `\`\`\`yawp-unit\n${JSON.stringify({ ...rest, rubric, days }, null, 2)}\n\`\`\``);
}

/**
 * The first day students draft the final piece: its title says so ("Draft
 * day", "Drafting"), or its objective drafts the essay or a full draft. Not a
 * day that drafts a thesis or a claim (Of Mice and Men, Nov 30: Day 8 "draft
 * a first thesis" is a lesson on the thesis).
 */
function draftDay(days: Day[]): number | null {
  const small = /\b(?:thesis|claim|topic sentence|outline)\b/i;
  const byTitle = days.find((d) => /\bdraft(?:s|ing)?\b/i.test(text(d.title)) && !small.test(text(d.title)) && !/\bpre-?draft/i.test(text(d.title)));
  const byObjective = days.find((d) => /\b(?:full|complete|whole|first|rough) draft\b|\bdraft(?:s|ing)? (?:at least )?(?:the|their|your|an?|one|two|a full|a complete)(?: \w+)? (?:essay|argument|analysis|paragraphs?)\b/i.test(text(d.objective)));
  const found = [byTitle, byObjective].filter((d): d is Day => typeof d?.day === 'number').sort((a, b) => (a.day as number) - (b.day as number))[0];
  return found ? (found.day as number) : null;
}

/**
 * The criteria not taught before students draft; and an argument essay's
 * counterclaim when no criterion grades it (Nov 30: both argument units
 * dropped it, so nothing was flagged).
 */
export function untaughtCriteria(reply: string): { criteria: string[]; draft: number | null } | null {
  const found = mapOf(reply);
  if (!found || !Array.isArray(found.map.rubric)) return null;
  // No single drafting day when the essay is written a part a day (Of Mice and Men, Nov 30): only the counterclaim is checked.
  const draft = draftDay(found.map.days ?? []);
  const rubric = found.map.rubric as Array<{ criterion?: unknown; taughtOn?: unknown }>;
  const criteria = draft
    ? rubric
        .filter((item) => typeof item?.criterion === 'string' && !(typeof item.taughtOn === 'number' && item.taughtOn >= 1 && item.taughtOn < draft))
        .map((item) => item.criterion as string)
    : [];
  const argument = /\bargument(?:ative)?\b|\bpersuasive\b/i.test(text(found.map.endsWith));
  if (argument && !rubric.some((item) => /\bcounter/i.test(text(item?.criterion)))) criteria.push('A counterclaim answered (an argument essay needs one, and the rubric does not grade it)');
  return criteria.length ? { criteria, draft } : null;
}

export const UNTAUGHT_LABEL = '**Not yet taught before students draft:**';

/** One line after the board naming what the rubric grades and no day before drafting teaches. */
export function withUntaughtNote(reply: string): string {
  const untaught = untaughtCriteria(reply);
  if (!untaught || reply.includes(UNTAUGHT_LABEL)) return reply;
  const found = mapOf(reply)!;
  const at = found.match.index + found.match[0].length;
  const line = `${UNTAUGHT_LABEL} ${untaught.criteria.map((criterion) => criterion.replace(/\.$/, '')).join('; ')}. ${untaught.criteria.length > 1 ? 'Give each' : 'Give it'} a day, or a named part of one, before ${untaught.draft ? `Day ${untaught.draft}` : 'students draft'}, or take it off the rubric.`;
  const rest = reply.slice(at).replace(/^\s*/, '');
  return `${reply.slice(0, at)}\n\n${line}${rest ? `\n\n${rest}` : '\n'}`;
}
