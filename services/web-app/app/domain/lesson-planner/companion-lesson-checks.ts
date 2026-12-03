/**
 * Companion lessons and the questions card, checked in code (fix plan D1–D3;
 * the Nov 30 first test of companion lessons):
 *
 * - D1: Romeo and Juliet with "a short video clip as a companion" came with a
 *   poem. When a clip was asked for and the lesson has none, the teacher is told.
 * - D2: Macbeth "paired with Shelley's 'Ozymandias'" skipped the card it was
 *   told to ask, and said nowhere what it was built for. When the card was due
 *   and did not come, the lesson says it was not asked, and invites the answer.
 * - D3: in two of three companion lessons the writing asked about one text.
 *   A Short Response that names no companion goes to the repair pass.
 */
export type CompanionProblem = { what: string; words: string; note: string };

const CLIP_ASKED = /\b(?:video|clip|film clip|recording|footage)\b/i;
const CLIP_GIVEN = /\b(?:clip|video|watch(?:es|ing)?|recording|footage)\b/i;

/** D1: a clip was asked for, and the lesson pairs something else. */
export function clipAskedNotGiven(asked: string[], reply: string): string | null {
  const request = asked.find((message) => /\bcompanion|\bpair/i.test(message) && CLIP_ASKED.test(message));
  if (!request) return null;
  const plan = reply.replace(/```yawp-slides[\s\S]*?```/g, ' ');
  return CLIP_GIVEN.test(plan) ? null : 'You asked for a video clip as the companion, and this lesson pairs a text instead: ask me to rebuild it around a clip.';
}

/** D2: the card was due and the lesson came without it: it says so, under its title. */
export function withBuiltForWhenNotAsked(reply: string, cardWasDue: boolean): string {
  if (!cardWasDue || /```yawp-ask\b/.test(reply) || /\bBuilt for:/i.test(reply)) return reply;
  const masked = reply.replace(/```[\s\S]*?```/g, (fence) => ' '.repeat(fence.length));
  const heading = /^\s{0,3}#{1,3}\s+\S[^\n]*$/m.exec(masked);
  if (!heading) return reply;
  const at = heading.index + heading[0].length;
  return `${reply.slice(0, at)}\n\n*Built for: not asked yet. Tell me the one thing students should leave with, and I'll rebuild it around that.*${reply.slice(at)}`;
}

const WRITING = /```yawp-daily-pages\n([\s\S]*?)```/g;

/** D3: a companion lesson whose Short Response asks about one text. */
export function companionWritingProblems(reply: string, companions: string[]): CompanionProblem[] {
  if (!companions.length) return [];
  const titles = companions.map((title) => title.replace(/[“”"]/g, '').trim().toLowerCase()).filter((title) => title.length >= 4);
  const prompts = [...reply.matchAll(WRITING)].map((match) => match[1]!).filter((body) => /^kind:\s*daily-pages\s*$/m.test(body));
  if (!prompts.length) return [];
  if (prompts.some((body) => titles.some((title) => body.toLowerCase().includes(title)))) return [];
  const prompt = prompts[0]!.split('\n').filter((line) => line.trim() && !/^(?:kind|id|title|type|minutes):/i.test(line.trim())).join(' ').trim();
  if (!prompt) return [];
  const named = companions.map((title) => `“${title.replace(/[“”"]/g, '')}”`).join(' and ');
  return [
    {
      what: `This is a companion lesson, and its Short Response asks about one text. Rewrite the prompt so students make one claim of their own about the topic the two texts share, drawing on both the work and ${named}, with a line or moment from each. Keep its length and voice.`,
      words: prompt.slice(0, 200),
      note: `The Short Response asks about one text: ask it across both, the work and ${named}.`,
    },
  ];
}
