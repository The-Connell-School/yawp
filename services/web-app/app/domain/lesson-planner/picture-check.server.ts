/**
 * The second look (Nov 22, night; D4 in the pictures plan): before a found
 * picture is kept, a small model sees it beside what the slide asked for and
 * keeps it or not, and writes its alt text from what is actually in it.
 *
 * The rules in the lookup catch what they were written for (a county map, a
 * film poster, a novel's cover for its characters); this catches what no one
 * has seen yet. If the look fails, the rule-checked pictures are kept and
 * said to be unchecked: the step never takes every picture away because the
 * model was unavailable.
 */
import { z } from 'zod';
import { readLenientJson } from './lenient-json';

export type LookCandidate = {
  n: number;
  subject: string;
  shows?: string;
  /** What the slide says, as the teacher will project it. */
  words?: string;
  bytes: Uint8Array;
  contentType: 'image/jpeg' | 'image/png';
};
export type LookVerdict = { keep: boolean; alt?: string; why?: string };
/** One request to the model: a system prompt and the user turn's content blocks; its text answer back. */
export type LookAt = (
  system: string,
  content: Array<Record<string, unknown>>
) => Promise<string>;

export const SECOND_LOOK_SYSTEM = `You check pictures before they go on the slides of a lesson a teacher will project to a class of teenagers. Each picture was found for a subject; the slide's words are given. A wrong picture is worse than none.

For each picture decide "keep": true only if all of these hold:
- It shows the subject itself: a portrait or photograph of the person; the place; the event or what it left; the object, building, document or artwork. A book's cover only when the subject is the book, and only a first edition's cover or title page, or one printed before 1930: never a modern paperback or reprint, a cover in another language than the lesson's, or a cover cut off at its edges (Kevin, Nov 25: a modern Spanish paperback on a title slide was "unacceptable"); a film poster only when the subject is the film. Not a different person, place or thing that shares the name, and not something merely nearby or related.
- It would read when projected: not a page of small type, a blank, a logo, or a tiny detail.
- A character in a novel, play or film has no photograph: never keep a film still, a film poster, a modern book cover or an actor's publicity photograph for a fictional character. Art of the work is different and is kept: a painting, engraving or first-edition illustration of a scene (Fuseli's Lady Macbeth, Millais's Ophelia, a nineteenth-century actor painted or photographed in the role, a first edition's title page) when the subject is that artwork, that work or that scene.
- A figure of myth, legend or scripture has no photograph (Prometheus, Pandora, Medusa): a painting, sculpture, engraving or ancient vase painting of that figure or its story is the figure's picture and is kept. A landscape, a photograph of the place the myth is set in, or a statue of a different person is not.
- It comes from the subject's own world and time. Not a modern example standing in for a historical thing (a present-day rescue team for a 1917 gas mask, a modern apartment block for an 1890s tenement, a cathedral's porch for a Florida front porch, a royal state coach for a country carriage, a restored tourist site for the town as it was).
- It is not a metaphor. A picture frame for a "frame narrative", a mask for "identity", scales for "justice": never keep these; a picture only decorates when it is not the thing the slide teaches.
- It is fit for school: no graphic violence, gore, corpses or nudity. Never keep a photograph of an atrocity or its victims; a teacher chooses those.

- It agrees with the slide's words, which are its caption: what they say the picture is (who, what, how many, when) must be what it shows. A woman with her children is not "migrant workers on the road"; a ninth-century bronze is not an object of the 1800s; one actress's portrait is not "flappers dancing"; ripe fruit is not a tree in blossom; a building of today is not the town as it was. A true picture of the subject that contradicts its caption is not kept.

What the slide says it "should show" is a preference, not a test: keep a true picture of the subject even when it shows another side of it (a farm buried in dust for "a dust storm rolling over a town").

For each picture also write "alt": one plain sentence saying what is actually in the picture, for a student who cannot see it. When you do not keep it, write "why": a few words.

Answer with JSON only, no other text:
{"pictures": [{"n": <number>, "keep": true or false, "alt": "<sentence>", "why": "<reason, when not kept>"}]}`;

/** Cut short, never refused: one long sentence must not lose the whole answer. */
const words = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((text) => (text ?? '').trim().slice(0, max));
const Answer = z.object({
  pictures: z.array(
    z.object({
      n: z.coerce.number().int(),
      keep: z.union([
        z.boolean(),
        z
          .string()
          .regex(/^(true|false|yes|no)$/i)
          .transform((text) => /^(true|yes)$/i.test(text)),
      ]),
      alt: words(300),
      why: words(200),
    })
  ),
});

/** The answer's shape, for the API's structured outputs. */
export const SECOND_LOOK_SCHEMA = {
  type: 'object',
  properties: {
    pictures: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          keep: { type: 'boolean' },
          alt: { type: 'string' },
          why: { type: 'string' },
        },
        required: ['n', 'keep', 'alt', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['pictures'],
  additionalProperties: false,
} as const;

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

/** The user turn: for each picture, what it was found for, then the picture; then the question. */
export function secondLookContent(
  candidates: LookCandidate[]
): Array<Record<string, unknown>> {
  const content: Array<Record<string, unknown>> = [];
  for (const candidate of candidates) {
    const lines = [`Picture ${candidate.n}. Subject: ${candidate.subject}.`];
    if (candidate.shows) lines.push(`It should show: ${candidate.shows}.`);
    if (candidate.words) lines.push(`The slide says: ${candidate.words}`);
    content.push({ type: 'text', text: lines.join(' ') });
    content.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: candidate.contentType,
        data: base64(candidate.bytes),
      },
    });
  }
  content.push({
    type: 'text',
    text: `Check each of the ${candidates.length} pictures above. JSON only.`,
  });
  return content;
}

/** The verdicts, read leniently: the first JSON object in the answer, checked. Nothing readable is no verdict at all. */
export function readSecondLookAnswer(
  text: string
): Map<number, LookVerdict> | null {
  const answer = readLenientJson(text, Answer);
  if (!answer) return null;
  const verdicts = new Map<number, LookVerdict>();
  for (const entry of answer.pictures) {
    if (verdicts.has(entry.n)) continue;
    verdicts.set(entry.n, {
      keep: entry.keep,
      ...(entry.alt ? { alt: entry.alt } : {}),
      ...(entry.why ? { why: entry.why } : {}),
    });
  }
  return verdicts;
}

/** Pictures per request: a few at a time, side by side, so one slow answer costs only its own (Night, Nov 22: one request for every picture ran out of time). */
const BATCH = 4;

/**
 * Each picture's verdict, by its number, for the pictures the model answered
 * for. A picture with no verdict (its request failed, ran out of time, or its
 * answer left it out) was not looked at, and the caller does not keep it:
 * on the preview a look that ran out of time let a photograph of the
 * Auschwitz selection ramp onto a slide.
 */
export async function secondLook(
  candidates: LookCandidate[],
  look: LookAt
): Promise<{ verdicts: Map<number, LookVerdict>; unchecked: number }> {
  const verdicts = new Map<number, LookVerdict>();
  const batches: LookCandidate[][] = [];
  for (let i = 0; i < candidates.length; i += BATCH)
    batches.push(candidates.slice(i, i + BATCH));
  await Promise.all(
    batches.map(async (batch) => {
      let answer: string;
      try {
        answer = await look(SECOND_LOOK_SYSTEM, secondLookContent(batch));
      } catch {
        return;
      }
      const read = readSecondLookAnswer(answer);
      if (!read) return;
      const asked = new Set(batch.map((candidate) => candidate.n));
      for (const [n, verdict] of read)
        if (asked.has(n)) verdicts.set(n, verdict);
    })
  );
  return {
    verdicts,
    unchecked: candidates.filter((candidate) => !verdicts.has(candidate.n))
      .length,
  };
}
