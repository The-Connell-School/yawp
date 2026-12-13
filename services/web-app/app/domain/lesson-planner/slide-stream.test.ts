import { describe, expect, it } from 'bun:test';
import { SlideStream } from './slide-stream';
import { SLIDE_DECK_FENCE } from './slide-deck';

const deck = {
  title: 'Ozymandias',
  subtitle: 'English 10',
  slides: [
    { layout: 'title', title: 'Ozymandias', subtitle: 'Percy Bysshe Shelley, 1818', minutes: 1, speakerNotes: 'Read the title aloud.' },
    { layout: 'bullets', title: 'Today', bullets: ['Read the poem', 'Find the turn {not a brace}', 'Write'], minutes: 2, speakerNotes: 'The plan.' },
    { layout: 'prompt', title: 'Who wanted to be remembered?', body: 'Think of someone — real or "fictional" — who wanted to be remembered.', minutes: 5, speakerNotes: 'Two minutes to write.' },
  ],
};

const reply = `## Ozymandias\n\nThe lesson, then the deck.\n\n\`\`\`${SLIDE_DECK_FENCE}\n${JSON.stringify(deck, null, 2)}\n\`\`\`\n\nWant to change anything?`;

/** The reply fed in pieces, as it streams. */
function streamed(text: string, step: number) {
  const reader = new SlideStream();
  const seen: Array<{ index: number; title: string; at: number }> = [];
  for (let end = step; end < text.length + step; end += step) {
    for (const s of reader.read(text.slice(0, end))) seen.push({ index: s.index, title: s.slide.title, at: end });
  }
  return seen;
}

describe('the slides as they are written (Dec 2)', () => {
  it('hands on each slide once, in order, as soon as it closes', () => {
    for (const step of [1, 7, 64, reply.length]) {
      const seen = streamed(reply, step);
      expect(seen.map((s) => s.index)).toEqual([0, 1, 2]);
      expect(seen.map((s) => s.title)).toEqual(['Ozymandias', 'Today', 'Who wanted to be remembered?']);
    }
    // With small pieces, the first slide comes before the last one is written.
    const seen = streamed(reply, 7);
    expect(seen[0].at).toBeLessThan(reply.indexOf('Who wanted'));
  });

  it('carries the deck title for drawing', () => {
    const [first] = new SlideStream().read(reply);
    expect(first.deck.title).toBe('Ozymandias');
    expect(first.deck.subtitle).toBe('English 10');
  });

  it('is nothing without a deck', () => {
    expect(new SlideStream().read('## A lesson\n\nNo slides here.')).toEqual([]);
  });

  it('leaves out a slide that fails, and keeps the places of the rest', () => {
    const bad = { ...deck, slides: [deck.slides[0], { layout: 'nonsense' }, deck.slides[2]] };
    const text = `\`\`\`${SLIDE_DECK_FENCE}\n${JSON.stringify(bad)}\n\`\`\``;
    expect(new SlideStream().read(text).map((s) => s.index)).toEqual([0, 2]);
  });

  it('starts over when a new call begins', () => {
    const reader = new SlideStream();
    expect(reader.read(reply).length).toBe(3);
    expect(reader.read('Let me look that up.').length).toBe(0);
    expect(reader.read(reply).map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it('reads a deck whose slides come first', () => {
    const text = `\`\`\`${SLIDE_DECK_FENCE}\n{"slides": [${JSON.stringify(deck.slides[1])}], "title": "Later"}\n\`\`\``;
    const [only] = new SlideStream().read(text);
    expect(only.slide.title).toBe('Today');
    expect(only.deck.title).toBe('Slides');
  });
});
