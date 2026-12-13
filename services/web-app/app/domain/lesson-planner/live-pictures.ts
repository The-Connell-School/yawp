/**
 * The deck's own pictures on the miniatures while it is written (Kevin, Dec 3:
 * "I want teachers to feel like they recognize things"). The pure half: each
 * picture found for a subject, put where the slide asked for it, by the same
 * rule the finished deck uses. A preview only: the finished deck's pictures
 * are found, checked and kept after the reply, as before.
 */
import type { DeckPictures } from './deck-pictures';
import { withFoundPictures } from './picture-wants';
import type { SlideDeck } from './slide-deck';

/** A subject's lead picture on Wikipedia, as a small thumbnail to draw. */
export type LivePicture = { url: string; width: number | null; height: number | null; title: string };

/** Preview ids never collide with a kept picture's. */
const LIVE_ID = 'live:';

export function withLivePictures<T extends SlideDeck>(
  deck: T,
  found: Record<string, LivePicture>
): { deck: T; pictures: DeckPictures } {
  const keys = Object.keys(found);
  if (!keys.length) return { deck, pictures: {} };
  const ids = new Map(keys.map((key) => [key, `${LIVE_ID}${key}`]));
  const pictures: DeckPictures = Object.fromEntries(
    keys.map((key) => {
      const picture = found[key]!;
      return [
        `${LIVE_ID}${key}`,
        { id: `${LIVE_ID}${key}`, altText: picture.title, width: picture.width, height: picture.height, src: picture.url },
      ];
    })
  );
  return { deck: withFoundPictures(deck, ids), pictures };
}
