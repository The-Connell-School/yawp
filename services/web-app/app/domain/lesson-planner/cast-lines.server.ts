/**
 * Meet the people first (L1), made in code. A cast card gives each person's
 * name, title and relationships, never what they are like or do: the Nov 29–30
 * novels still had "Leads; makes the decisions" / "Follows; relies on George"
 * (Of Mice and Men). A line with no relationship in it is rewritten by a short
 * model call as one, and code puts it in place.
 */
import { z } from 'zod';
import { castLinesToRewrite, RELATION, withCastLines } from './fiction-cleanups';
import { readLenientJson } from './lenient-json';

export type AskCastLines = (system: string, prompt: string) => Promise<string>;

export const CAST_LINES_SYSTEM = `You fix the cast card of a high school literature lesson, shown to students before they read. Each line must say only who the person is to others: their title or position and their relationships ("George's friend, who travels with him"; "Okonkwo's father"; "Owner of the ranch"). Never what they are like, want, fear or do in the story, and nothing students have not yet read.

For each person listed, write that one line, at most 60 characters, true to the opening of the work.
Answer with JSON only: {"lines": [{"label": "<the name as given>", "text": "<the line>"}]}`;

export const CAST_LINES_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: { type: 'object', properties: { label: { type: 'string' }, text: { type: 'string' } }, required: ['label', 'text'], additionalProperties: false },
    },
  },
  required: ['lines'],
  additionalProperties: false,
} as const;

const Answer = z.object({ lines: z.array(z.object({ label: z.string(), text: z.string() })) });

/** The rewritten lines, by name; only ones that name a relationship are kept. */
export async function castLinesFor(reply: string, work: string, ask: AskCastLines | undefined): Promise<Map<string, string>> {
  const lines = castLinesToRewrite(reply);
  if (!ask || !lines.length) return new Map();
  try {
    const answer = readLenientJson(await ask(CAST_LINES_SYSTEM, `The work: ${work.slice(0, 300)}\n\n${lines.map((line) => `${line.label}: ${line.text}`).join('\n')}`), Answer);
    return new Map(
      (answer?.lines ?? [])
        .map((line) => [line.label.trim(), line.text.replace(/\s+/g, ' ').trim().slice(0, 80)] as const)
        .filter(([label, text]) => lines.some((l) => l.label === label) && RELATION.test(text))
    );
  } catch {
    return new Map();
  }
}

export { withCastLines };
