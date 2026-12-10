/**
 * Class starters asked as open questions (R27), made in code. The rule is in
 * the instructions and the repair pass is asked for it, and still: the Nov 29
 * Of Mice and Men and Macbeth unit maps opened most days on a claim ("Once
 * you cross a line, the next line gets easier to cross."), and Their Eyes
 * Were Watching God's lesson kept "You can love someone and still not belong
 * with them." through two repairs.
 *
 * A short model call asks each claim as one open question on the same topic,
 * about students' own lives, and code puts the questions in place: a unit
 * day's `starter`, or a lesson's class-starter block (its library id goes:
 * the words are no longer the library's) and the slide that shows it.
 */
import { z } from 'zod';
import { asks } from './fiction-cleanups';
import { readLenientJson } from './lenient-json';

export type AskStarterQuestions = (system: string, prompt: string) => Promise<string>;

const UNIT = /```yawp-unit\n([\s\S]*?)```/;
const STARTER_BLOCK = /```yawp-daily-pages\n([\s\S]*?)```/g;

type Claim = { text: string; where: 'unit' | 'block' };

const blockText = (body: string) =>
  body
    .split('\n')
    .filter((line) => line.trim() && !/^(?:kind|id|title|type|minutes):/i.test(line.trim()))
    .join(' ')
    .trim();

/** The class starters that claim rather than ask: a unit's days, or a lesson whose every starter is a claim. */
export function claimStartersIn(reply: string): Claim[] {
  const unit = UNIT.exec(reply);
  if (unit) {
    try {
      const map = JSON.parse(unit[1]!) as { days?: Array<{ starter?: unknown }> };
      return (map.days ?? []).flatMap((day) => (typeof day.starter === 'string' && day.starter.trim() && !asks(day.starter) ? [{ text: day.starter, where: 'unit' as const }] : []));
    } catch {
      return [];
    }
  }
  const starters = [...reply.matchAll(STARTER_BLOCK)].filter((match) => /^kind:\s*class-starter\s*$/m.test(match[1]!)).map((match) => blockText(match[1]!)).filter(Boolean);
  if (!starters.length || starters.some(asks)) return [];
  return starters.map((text) => ({ text, where: 'block' as const }));
}

export const STARTER_QUESTIONS_SYSTEM = `You rewrite class starters for a high school English class. Each one below is a claim students are asked to agree or disagree with. Ask each as one open question on the same topic, about students' own lives and views, that they can answer honestly in a few minutes of writing.

- One question, in plain words a student this age uses, at most 30 words. It ends with a question mark.
- Keep the topic; drop the claim. Never a yes-or-no question, and never "agree or disagree".
- Never about the book or its characters: about the students' world.
Examples: "Power corrupts." → "When has having power over others changed how someone acted?" · "We need other people more than we like to admit." → "When have you needed someone more than you wanted to admit?"
Answer with JSON only, one question per starter, in the same order: {"questions": ["...", "..."]}`;

export const STARTER_QUESTIONS_SCHEMA = {
  type: 'object',
  properties: { questions: { type: 'array', items: { type: 'string' } } },
  required: ['questions'],
  additionalProperties: false,
} as const;

const Answer = z.object({ questions: z.array(z.string()) });

/** The questions, one for each claim, or null when the answer does not give one open question for each. */
export function readStarterQuestions(answer: string, claims: Claim[]): string[] | null {
  const read = readLenientJson(answer, Answer);
  if (!read || read.questions.length !== claims.length) return null;
  const questions = read.questions.map((question) => question.replace(/\s+/g, ' ').trim());
  return questions.every((question) => question.endsWith('?') && question.length <= 220 && asks(question)) ? questions : null;
}

/** The questions written for the claims; null when there are none, or no question could be had. */
export async function starterQuestionsFor(reply: string, ask: AskStarterQuestions | undefined): Promise<{ claims: Claim[]; questions: string[] } | null> {
  const claims = claimStartersIn(reply);
  if (!ask || !claims.length) return null;
  try {
    const questions = readStarterQuestions(await ask(STARTER_QUESTIONS_SYSTEM, claims.map((claim, i) => `${i + 1}. ${claim.text}`).join('\n')), claims);
    return questions ? { claims, questions } : null;
  } catch {
    return null;
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The reply with each claim asked as its question: on the unit's day, or in the starter block and on the slide that shows it. */
export function withStarterQuestions(reply: string, found: { claims: Claim[]; questions: string[] } | null): string {
  if (!found) return reply;
  let out = reply;
  const unit = UNIT.exec(out);
  if (unit && found.claims.every((claim) => claim.where === 'unit')) {
    try {
      const map = JSON.parse(unit[1]!) as { days?: Array<{ starter?: unknown }> };
      const pairs = new Map(found.claims.map((claim, i) => [claim.text, found.questions[i]!]));
      for (const day of map.days ?? []) if (typeof day.starter === 'string' && pairs.has(day.starter)) day.starter = pairs.get(day.starter);
      return out.replace(unit[0], `\`\`\`yawp-unit\n${JSON.stringify(map, null, 2)}\n\`\`\``);
    } catch {
      return reply;
    }
  }
  found.claims.forEach((claim, i) => {
    const question = found.questions[i]!;
    out = out.replace(STARTER_BLOCK, (block, body: string) => {
      if (!/^kind:\s*class-starter\s*$/m.test(body) || blockText(body) !== claim.text) return block;
      // Its old title goes too: it named the claim, not the question (N7h, Nov 30).
      const head = body.split('\n').filter((line) => /^(?:kind|type|minutes):/i.test(line.trim()));
      return `\`\`\`yawp-daily-pages\n${[...head, question].join('\n')}\n\`\`\``;
    });
    // The slide that shows the claim, as the deck's JSON writes it.
    out = out.replace(new RegExp(`("(?:body|question)":\\s*)${escape(JSON.stringify(claim.text))}`, 'g'), `$1${JSON.stringify(question)}`);
  });
  return out;
}
