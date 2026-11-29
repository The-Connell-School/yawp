import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSlideDeck } from './slide-deck';
import { needsWorldSlide, readWorldSlide, withWorldSlideAdded, worldSlideFor } from './world-slide.server';

// Of Mice and Men, day 1, from the Nov 28 novel retest: a map, no world slide.
const MICE = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-day-1-nov-28.md'), 'utf8');

const ANSWER = JSON.stringify({
  title: 'Salinas Valley, 1930s',
  body: 'What work and travel looked like when the novel was written.',
  scenes: [
    { label: 'Migrant workers, 1930s', note: 'Men like George and Lennie moved from farm to farm for work.', subject: 'Dorothea Lange migrant farm workers California 1936', shows: 'men working a field' },
    { label: 'A bunkhouse', note: 'Where ranch hands slept and kept what they owned.', subject: 'ranch bunkhouse 1930s California photograph', shows: 'rows of bunks' },
    { label: 'A bindle', note: 'Everything a worker owned, rolled in a blanket.', subject: 'hobo bindle 1930s photograph', shows: 'a man carrying a bedroll' },
  ],
  speakerNotes: 'Point out the open fields, then the bunks. Ask: what do you notice about what these men own?',
});

const layouts = (reply: string) => {
  const deck = readSlideDeck(reply);
  return deck.kind === 'deck' ? deck.deck.slides.map((slide) => slide.layout) : [];
};

describe('the world slide, in code (L3; Nov 28 novel retest: no world slide in four lessons)', () => {
  it('is needed in a novel, play or story lesson with a map and no world slide', () => {
    expect(needsWorldSlide(MICE, 'novel')).toBe(true);
    expect(needsWorldSlide(MICE, 'play')).toBe(true);
  });

  it('is not needed for another genre, with no genre (the flag off), or with no map', () => {
    expect(needsWorldSlide(MICE, 'grammar')).toBe(false);
    expect(needsWorldSlide(MICE, 'poem')).toBe(false);
    expect(needsWorldSlide(MICE, null)).toBe(false);
    expect(needsWorldSlide(MICE.replace(/"layout": "map"/g, '"layout": "notes"'), 'novel')).toBe(false);
    expect(needsWorldSlide('A lesson with no deck.', 'novel')).toBe(false);
  });

  it('goes right after the map, and the deck still builds', () => {
    const slide = readWorldSlide(ANSWER)!;
    const out = withWorldSlideAdded(MICE, slide);
    const after = layouts(out);
    expect(after.indexOf('world')).toBe(after.indexOf('map') + 1);
    expect(after.length).toBe(layouts(MICE).length + 1);
    expect(needsWorldSlide(out, 'novel')).toBe(false);
  });

  it('turns each scene into a picture Yawp! goes on to find, and keeps to the slide limits', () => {
    const long = JSON.parse(ANSWER);
    long.title = 'The Salinas Valley of California during the years of the Great Depression';
    long.scenes[0].label = 'Migrant farm workers in the fields of the Salinas Valley in the summer of 1936';
    const slide = readWorldSlide(JSON.stringify(long))!;
    expect((slide.title as string).length).toBeLessThanOrEqual(40);
    const scenes = slide.scenes as Array<{ label: string; wants: { subject: string } }>;
    expect(scenes[0]!.label.length).toBeLessThanOrEqual(60);
    expect(scenes[0]!.wants.subject).toContain('Dorothea Lange');
    expect(slide.speakerNotes).toContain('notice');
  });

  it('is nothing when the answer is not a world slide, or the model fails', async () => {
    expect(readWorldSlide('no')).toBeNull();
    expect(readWorldSlide(JSON.stringify({ title: 'x', scenes: [{ label: 'one', subject: 'a' }] }))).toBeNull();
    expect(await worldSlideFor(MICE, 'novel', 'Of Mice and Men day 1', async () => { throw new Error('down'); })).toBeNull();
    expect(await worldSlideFor(MICE, 'grammar', 'x', async () => ANSWER)).toBeNull();
    expect(await worldSlideFor(MICE, 'novel', 'Of Mice and Men day 1', async () => ANSWER)).not.toBeNull();
  });
});
