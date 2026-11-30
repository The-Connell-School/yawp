/**
 * Three exit tickets to choose from (B3), made in code. The instructions say a
 * full lesson that closes on an exit ticket offers three, and in the Nov 29–30
 * novels most offered one. When a lesson has one or two, a short model call
 * writes the rest in the same format as the lesson's own (each a different
 * focus), each is read with the app's own parser, and code puts them after the
 * lesson's. A lesson with none is left alone: whether it closes on a ticket is
 * the plan's choice.
 */
import { z } from 'zod';
import { readPlannedExitTickets } from './exit-ticket-block';
import { readLenientJson } from './lenient-json';

export type AskExitTickets = (system: string, prompt: string) => Promise<string>;

const BLOCK = /```yawp-exit-ticket\n([\s\S]*?)```/g;

/** The lesson's exit-ticket blocks, when it has one or two (and is not a unit map). */
export function exitTicketsToAdd(reply: string): { bodies: string[]; need: number } | null {
  if (/```yawp-unit\b/.test(reply)) return null;
  const bodies = [...reply.matchAll(BLOCK)].map((match) => match[1]!.trim());
  if (!bodies.length || bodies.length >= 3) return null;
  return { bodies, need: 3 - bodies.length };
}

export const EXIT_TICKETS_SYSTEM = `You add exit tickets to a high school English lesson so the teacher has three to choose from. You are given the lesson's own ticket blocks and the lesson. Write the number asked for, each:
- in exactly the same format as the lesson's own: the same keys, one "key: value" per line, nothing else (no fences, no headings, no quotation marks);
- with a different "focus" (or "kind") from every ticket already there: for checks, one of understand-text (understanding of the text), explain-concept (a term the lesson taught) and ask-question (a question they still have);
- about what this lesson taught and read today, never what it means (no theme handed to students).
Answer with JSON only: {"tickets": ["<the block's lines, joined with \\n>"]}`;

export const EXIT_TICKETS_SCHEMA = {
  type: 'object',
  properties: { tickets: { type: 'array', items: { type: 'string' } } },
  required: ['tickets'],
  additionalProperties: false,
} as const;

const Answer = z.object({ tickets: z.array(z.string()) });

const focusOf = (body: string) => /^(?:focus|kind):\s*(.+)$/im.exec(body.split('\n').find((line) => /^focus:/i.test(line)) ?? body)?.[1]?.trim().toLowerCase() ?? '';

/** The new blocks, each read by the app's own parser and with a focus of its own; none when they cannot be had. */
export async function exitTicketsFor(reply: string, ask: AskExitTickets | undefined): Promise<string[]> {
  const add = exitTicketsToAdd(reply);
  if (!ask || !add) return [];
  try {
    const answer = readLenientJson(
      await ask(EXIT_TICKETS_SYSTEM, `Write ${add.need} more.\n\nThe lesson's tickets:\n${add.bodies.map((body) => `---\n${body}`).join('\n')}\n\nThe lesson:\n${reply.replace(/```yawp-slides[\s\S]*?```/g, '').slice(0, 12_000)}`),
      Answer
    );
    const seen = new Set(add.bodies.map(focusOf));
    const kept: string[] = [];
    for (const raw of answer?.tickets ?? []) {
      const body = withExitTicketAnswers(`\`\`\`yawp-exit-ticket\n${raw.replace(/```[a-z-]*/g, '').trim()}\n\`\`\``).replace(/^```yawp-exit-ticket\n|\n```$/g, '');
      const focus = focusOf(body);
      if (!focus || seen.has(focus)) continue;
      if (readPlannedExitTickets(`\`\`\`yawp-exit-ticket\n${body}\n\`\`\``).tickets.length !== 1) continue;
      seen.add(focus);
      kept.push(body);
      if (kept.length === add.need) break;
    }
    return kept;
  } catch {
    return [];
  }
}

/** The reply with the new tickets right after the lesson's last one. */
export function withExitTickets(reply: string, bodies: string[]): string {
  if (!bodies.length) return reply;
  const blocks = [...reply.matchAll(BLOCK)];
  const last = blocks[blocks.length - 1];
  if (!last || last.index === undefined) return reply;
  const at = last.index + last[0].length;
  return `${reply.slice(0, at)}\n${bodies.map((body) => `\`\`\`yawp-exit-ticket\n${body}\n\`\`\``).join('\n')}${reply.slice(at)}`;
}

/**
 * A check with no "answer:" line is refused by the app's parser, and the
 * teacher never sees it (Gatsby, Nov 30: the planner wrote three tickets and
 * the third, an ask-question check, was dropped). It is open-ended unless it
 * says otherwise.
 */
export function withExitTicketAnswers(reply: string): string {
  return reply.replace(/```yawp-exit-ticket\n([\s\S]*?)```/g, (block, body: string) =>
    /^kind:\s*check\s*$/im.test(body) && !/^answer:/im.test(body) && !/^activity:/im.test(body)
      ? `\`\`\`yawp-exit-ticket\n${body.replace(/^(topic:.*)$/im, '$1\nanswer: subjective')}\`\`\``
      : block
  );
}
