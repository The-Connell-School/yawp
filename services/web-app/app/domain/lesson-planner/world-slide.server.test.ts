import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSlideDeck } from './slide-deck';
import { needsWorldSlide, readWorldSlide, withWorldScenesPictured, withWorldSlideAdded, worldSlideFor } from './world-slide.server';

// Of Mice and Men, day 1, from the Nov 28 novel retest: a map, no world slide.
const MICE = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-day-1-nov-28.md'), 'utf8');

const ANSWER = JSON.stringify({
  title: 'Salinas Valley, 1930s',
  body: 'What work and travel looked like when the novel was written.',
  scenes: [
    { label: 'Migrant workers, 1930s', note: 'Men like George and Lennie moved from farm to farm for work.', subject: 'Dorothea Lange', shows: 'migrant farm workers in a field' },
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

describe('withWorldScenesPictured: a world slide shows what was found (Of Mice and Men, Nov 29)', () => {
  const pictured = (images: Array<string | null>) => {
    const slide = readWorldSlide(ANSWER)!;
    const scenes = slide.scenes as Array<Record<string, unknown>>;
    images.forEach((image, i) => {
      if (image && scenes[i]) scenes[i]!.image = image;
    });
    return withWorldSlideAdded(MICE, slide);
  };
  const worldOf = (reply: string) => {
    const deck = readSlideDeck(reply);
    return deck.kind === 'deck' ? deck.deck.slides.find((slide) => slide.layout === 'world') : undefined;
  };

  it('drops the scenes with no picture when two or more have one, and names them for the teacher', () => {
    const out = withWorldScenesPictured(pictured(['cmx1b7g0y000x0ap3e4ew19wr', null, 'cmx1b7g0y000x0ap3e4ew19wq']));
    const world = worldOf(out)!;
    expect(world.scenes!.map((scene) => scene.label)).toEqual(['Migrant workers, 1930s', 'A bindle']);
    expect(world.speakerNotes).toContain('Pictures to add if you want them (Yawp! found none it could use): A bunkhouse.');
  });

  it('with fewer than two found it becomes a plain slide of the places, keeping the one picture (Things Fall Apart, Nov 30)', () => {
    const one = withWorldScenesPictured(pictured(['cmx1b7g0y000x0ap3e4ew19wr', null, null]));
    const slide = readSlideDeck(one).kind === 'deck' ? (readSlideDeck(one) as { deck: { slides: Array<Record<string, unknown>> } }).deck.slides.find((s) => s.title === 'Salinas Valley, 1930s')! : null;
    expect(slide!.layout).toBe('notes');
    expect((slide!.facts as string[])[0]).toContain('Migrant workers, 1930s');
    expect(slide!.image).toBe('cmx1b7g0y000x0ap3e4ew19wr');
    const none = withWorldScenesPictured(pictured([null, null, null]));
    expect(readSlideDeck(none).kind).toBe('deck');
    expect(none).not.toContain('"layout": "world"');
  });

  it('the notes speak only of the pictures shown', () => {
    const out = withWorldScenesPictured(pictured(['cmx1b7g0y000x0ap3e4ew19wr', null, 'cmx1b7g0y000x0ap3e4ew19wq']));
    const world = worldOf(out)!;
    expect(world.speakerNotes).not.toContain('bunks');
  });

  it('leaves a slide with all its pictures', () => {
    const all = pictured(['cmx1b7g0y000x0ap3e4ew19wr', 'cmx1b7g0y000x0ap3e4ew19wq', 'cmx1b7g0y000x0ap3e4ew19wp']);
    expect(withWorldScenesPictured(all)).toBe(all);
  });
});
