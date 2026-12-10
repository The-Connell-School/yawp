import { describe, expect, test } from 'bun:test';
import { withLivePictures } from './live-pictures';
import { pictureKey } from './picture-wants';
import type { SlideDeck } from './slide-deck';

const thumb = (url: string) => ({ url, width: 480, height: 320, title: 'X' });

describe('withLivePictures (Kevin, Dec 3: the preview shows the deck’s own pictures)', () => {
  const deck = {
    title: 'Prometheus',
    slides: [
      { layout: 'notes', title: 'Prometheus steals fire', wants: { subject: 'Prometheus' } },
      { layout: 'person', title: 'Two names', people: [{ name: 'Hesiod' }] },
      { layout: 'write', title: 'Write' },
    ],
  } as unknown as SlideDeck;

  test('puts each found picture where its slide asked for it, as a picture the screen can draw', () => {
    const live = withLivePictures(deck, {
      [pictureKey('Prometheus')]: thumb('https://upload.wikimedia.org/p.jpg'),
      [pictureKey('Hesiod')]: thumb('https://upload.wikimedia.org/h.jpg'),
    });
    const fire = live.deck.slides[0]!.image!;
    expect(live.pictures[fire]?.src).toBe('https://upload.wikimedia.org/p.jpg');
    const person = live.deck.slides[1]!.people![0]!.image!;
    expect(live.pictures[person]?.src).toBe('https://upload.wikimedia.org/h.jpg');
    expect(live.deck.slides[2]!.image).toBeUndefined();
  });

  test('a slide whose picture is not found yet is left as it was', () => {
    const live = withLivePictures(deck, {});
    expect(live.deck).toBe(deck);
    expect(live.pictures).toEqual({});
  });
});
