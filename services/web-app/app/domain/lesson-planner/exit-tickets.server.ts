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

/** The format of a check when the lesson has none to copy: the app's own keys. */
export const EXIT_TICKET_EXAMPLE = [
  'kind: check',
  'focus: understand-text',
  'topic: what the opening shows about the narrator',
  'answer: subjective',
  'mainPoints: one or two sentences on what a strong answer says',
  'mustMention: a specific word or line from today\'s reading',
  'watchFor: the mistake students most often make here',
].join('\n');

/** The closing slide sends students to an exit ticket in Yawp! (C2v, G1v, Dec 1: and the lesson had none). */
const sendsToTicket = (reply: string) => /"button":\s*"Exit ticket"/i.test(reply);

/** The lesson's exit-ticket blocks, when it has one or two, or none though its closing slide sends students to one (and it is not a unit map). */
export function exitTicketsToAdd(reply: string): { bodies: string[]; need: number } | null {
  if (/```yawp-unit\b/.test(reply)) return null;
  const bodies = [...reply.matchAll(BLOCK)].map((match) => match[1]!.trim());
  if (bodies.length >= 3 || (!bodies.length && !sendsToTicket(reply))) return null;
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
      await ask(
        EXIT_TICKETS_SYSTEM,
        `Write ${add.need} more.\n\n${add.bodies.length ? `The lesson's tickets:\n${add.bodies.map((body) => `---\n${body}`).join('\n')}` : `The lesson has none yet. Write three checks, one each of understand-text, explain-concept and ask-question, in exactly this format:\n---\n${EXIT_TICKET_EXAMPLE}`}\n\nThe lesson:\n${reply.replace(/```yawp-slides[\s\S]*?```/g, '').slice(0, 12_000)}`
      ),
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

/** The reply with the new tickets right after the lesson's last one, or, when it had none, at the end of its closing step. */
export function withExitTickets(reply: string, bodies: string[]): string {
  if (!bodies.length) return reply;
  const fenced = bodies.map((body) => `\`\`\`yawp-exit-ticket\n${body}\n\`\`\``).join('\n');
  const blocks = [...reply.matchAll(BLOCK)];
  const last = blocks[blocks.length - 1];
  if (last && last.index !== undefined) {
    const at = last.index + last[0].length;
    return `${reply.slice(0, at)}\n${fenced}${reply.slice(at)}`;
  }
  const masked = reply.replace(/```[\s\S]*?```/g, (fence) => fence.replace(/[^\n]/g, ' '));
  const closing = /^\s{0,3}##\s+.*\b(?:closing|close|exit|before you go|wrap)\b.*$/im.exec(masked);
  if (!closing) return reply;
  const next = masked.slice(closing.index + closing[0].length).search(/\n\s{0,3}#{1,2}\s+\S|\n---\s*\n|\n```/);
  const at = next < 0 ? reply.length : closing.index + closing[0].length + next;
  return `${reply.slice(0, at)}\n\n${fenced}\n${reply.slice(at)}`;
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
