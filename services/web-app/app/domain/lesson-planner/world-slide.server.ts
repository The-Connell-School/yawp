/**
 * Show the world (L3), made in code. The genre sets for a novel, a play and a
 * story ask for one `world` slide right after the map in a lesson that
 * introduces the text, and in the Nov 28 novel retest none of the four
 * lessons had one: Of Mice and Men, Gatsby and Things Fall Apart each had a
 * map and no picture of what the place and time looked like.
 *
 * When such a lesson has a map and no world slide, a short model call writes
 * the slide (two to four scenes, each a picture Yawp! goes on to find), and
 * code puts it right after the map. Any failure: the reply as it was.
 */
import { z } from 'zod';
import type { Genre } from './genre-rules';
import { readLenientJson } from './lenient-json';
import { readSlideDeck } from './slide-deck';

export type AskWorldSlide = (system: string, prompt: string) => Promise<string>;

const FICTION: ReadonlySet<Genre> = new Set<Genre>(['novel', 'play', 'story']);
const DECK = /```yawp-slides\n([\s\S]*?)```/;

type Slide = Record<string, unknown>;

function deckOf(reply: string): { match: RegExpExecArray; slides: Slide[]; deck: { slides: Slide[] } } | null {
  const match = DECK.exec(reply);
  if (!match) return null;
  try {
    const deck = JSON.parse(match[1]!) as { slides?: unknown };
    if (!Array.isArray(deck?.slides)) return null;
    return { match, slides: deck.slides as Slide[], deck: deck as { slides: Slide[] } };
  } catch {
    return null;
  }
}

/** A fiction lesson that sets the world on a map and shows none of it. */
export function needsWorldSlide(reply: string, genre: Genre | null): boolean {
  if (!genre || !FICTION.has(genre) || /```yawp-unit\b/.test(reply)) return false;
  const deck = deckOf(reply);
  if (!deck) return false;
  const layouts = deck.slides.map((slide) => slide.layout);
  return layouts.includes('map') && !layouts.includes('world');
}

export const WORLD_SLIDE_SYSTEM = `You add one slide to a high school English lesson that introduces a work of fiction. The lesson has a map of where the work is set, and nothing that shows what the place and time looked like. Write a "world" slide: two to four pictures side by side of what students need to see to read the opening pages.

- Choose pictures that show different things: the place as it looked then, its people, an object of the time, how they lived or worked. Real, findable pictures: a period photograph, a painting, a museum object. Never the novel's own characters, a scene from the plot, an idea, or the students' own world.
- "label": what the picture is, in a few words ("Migrant workers, 1930s"). At most 60 characters.
- "note": one short sentence on why it matters to the text, without giving away anything that happens in it. At most 150 characters.
- "subject": the one real thing the picture is of, by the exact title of its English Wikipedia article ("Salinas Valley", "Bindle", "Dust Bowl", "Mbari house"): a place, an event, an object or a work, and it is what the label says the picture shows. Never a photographer or an artist (a photographer's article shows their most famous picture, whatever it is), and never a thing from another time than the label's. Never a search phrase, never an idea, never a character in the novel. "shows": a few words on what the picture should show ("migrant farm workers in a field, 1930s").
- "title": the place and time ("Salinas Valley, 1930s"), at most 40 characters. "body": one line that frames the slide, or leave it empty.
- "speakerNotes": two or three sentences for the teacher: what to point out in each picture, in the order shown, and one question for students ("What do you notice about…?"). Never tell students what the work means.
Answer with JSON only: {"title": "...", "body": "...", "scenes": [{"label": "...", "note": "...", "subject": "...", "shows": "..."}], "speakerNotes": "..."}`;

export const WORLD_SLIDE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    body: { type: 'string' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { label: { type: 'string' }, note: { type: 'string' }, subject: { type: 'string' }, shows: { type: 'string' } },
        required: ['label', 'note', 'subject', 'shows'],
        additionalProperties: false,
      },
    },
    speakerNotes: { type: 'string' },
  },
  required: ['title', 'body', 'scenes', 'speakerNotes'],
  additionalProperties: false,
} as const;

const Answer = z.object({
  title: z.string().trim().min(1),
  body: z.string().optional(),
  scenes: z.array(z.object({ label: z.string().trim().min(1), note: z.string().optional(), subject: z.string().trim().min(1), shows: z.string().optional() })).min(2),
  speakerNotes: z.string().optional(),
});

/** Shortened at a word, never past `max`. */
function cut(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const at = clean.lastIndexOf(' ', max - 1);
  return `${clean.slice(0, at > max / 2 ? at : max - 1).replace(/[,;:.\s]+$/, '')}…`;
}

/** The model's answer as a `world` slide, or null when it is not one. */
export function readWorldSlide(answer: string): Slide | null {
  const read = readLenientJson(answer, Answer);
  if (!read) return null;
  const slide: Slide = {
    layout: 'world',
    title: cut(read.title, 40),
    ...(read.body?.trim() ? { body: cut(read.body, 140) } : {}),
    scenes: read.scenes.slice(0, 4).map((scene) => ({
      label: cut(scene.label, 60),
      ...(scene.note?.trim() ? { note: cut(scene.note, 160) } : {}),
      wants: { subject: cut(scene.subject, 120), ...(scene.shows?.trim() ? { shows: cut(scene.shows, 160) } : {}) },
    })),
    speakerNotes: cut(read.speakerNotes?.trim() || 'Step through the pictures one at a time and ask what students notice in each.', 2_000),
  };
  return slide;
}

/** The reply with `slide` right after the deck's last map; the reply as it was if the deck would not build. */
export function withWorldSlideAdded(reply: string, slide: Slide): string {
  const deck = deckOf(reply);
  if (!deck) return reply;
  const at = deck.slides.map((s) => s.layout).lastIndexOf('map');
  if (at < 0) return reply;
  deck.slides.splice(at + 1, 0, slide);
  const out = reply.replace(deck.match[0], `\`\`\`yawp-slides\n${JSON.stringify(deck.deck, null, 2)}\n\`\`\``);
  if (readSlideDeck(reply).kind === 'deck' && readSlideDeck(out).kind !== 'deck') return reply;
  return out;
}

/** The lesson, for the model: the request and the plan, with the deck's slides by title. */
export function worldSlidePrompt(reply: string, request: string): string {
  const deck = deckOf(reply);
  const map = deck?.slides.find((slide) => slide.layout === 'map');
  const plan = reply.replace(/```[\s\S]*?```/g, ' ').slice(0, 6_000);
  return `The teacher asked: ${request.slice(0, 600)}\n\nThe map slide: ${JSON.stringify(map ?? {}).slice(0, 1_500)}\n\nThe lesson plan:\n${plan}`;
}

/** The world slide written, ready to add after the repair; null when none is needed or it could not be written. */
export async function worldSlideFor(reply: string, genre: Genre | null, request: string, ask: AskWorldSlide | undefined): Promise<Slide | null> {
  if (!ask || !needsWorldSlide(reply, genre)) return null;
  try {
    return readWorldSlide(await ask(WORLD_SLIDE_SYSTEM, worldSlidePrompt(reply, request)));
  } catch {
    return null;
  }
}

/**
 * A world slide shows what was found (Nov 29: Of Mice and Men's world slide
 * showed one picture beside three empty boxes). When two or more of its
 * scenes have a picture, the scenes with none leave the slide, and the
 * teacher's notes name them to add in the deck studio. With fewer than two,
 * the slide is left for the teacher to fill.
 */
export function withWorldScenesPictured(reply: string): string {
  const deck = deckOf(reply);
  if (!deck) return reply;
  let changed = false;
  for (const slide of deck.slides) {
    if (slide.layout !== 'world' || !Array.isArray(slide.scenes)) continue;
    const scenes = slide.scenes as Array<{ label?: string; note?: string; image?: string; wants?: unknown }>;
    const pictured = scenes.filter((scene) => scene.image);
    if (pictured.length === scenes.length) continue;
    const missing = scenes.filter((scene) => !scene.image).map((scene) => scene.label).filter((label): label is string => Boolean(label));
    // The notes speak only of what is shown (Nov 30: they walked the teacher through dropped pictures).
    const keyWords = missing.flatMap((label) => label.split(/[\s,;:—–-]+/).filter((word) => word.length >= 5 && !/^(?:\d{4}s?|early|after|before|their|which)$/i.test(word)));
    const notes = (typeof slide.speakerNotes === 'string' ? slide.speakerNotes : '')
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => !keyWords.map((word) => word.replace(/[^\p{L}]/gu, '').slice(0, 4).toLowerCase()).some((stem) => stem.length === 4 && new RegExp(`\\b${stem}`).test(sentence.toLowerCase())))
      .join(' ')
      .trim();
    const add = `Pictures to add if you want them (Yawp! found none it could use): ${missing.join('; ')}.`;
    if (pictured.length >= 2) {
      slide.scenes = pictured;
    } else {
      // Fewer than two found (Things Fall Apart, Nov 30: four empty boxes): a plain
      // slide of the places and things, with the one picture found, if any.
      slide.layout = 'notes';
      slide.facts = scenes.slice(0, 3).map((scene) => `${scene.label ?? ''}${scene.note ? `: ${scene.note}` : ''}`.slice(0, 200));
      const one = pictured[0];
      if (one?.image) slide.image = one.image;
      if (one?.wants) slide.wants = one.wants;
      delete slide.scenes;
    }
    slide.speakerNotes = `${notes}${notes ? '\n\n' : ''}${add}`.slice(0, 2_000);
    changed = true;
  }
  if (!changed) return reply;
  const out = reply.replace(deck.match[0], `\`\`\`yawp-slides\n${JSON.stringify(deck.deck, null, 2)}\n\`\`\``);
  return readSlideDeck(reply).kind === 'deck' && readSlideDeck(out).kind !== 'deck' ? reply : out;
}
