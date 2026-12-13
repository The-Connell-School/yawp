/**
 * The slides as they are written (Kevin, Dec 2): "while it's loading... should
 * show miniatures of the slides as they build it."
 *
 * Under the progress bar, each slide is drawn small as soon as the planner has
 * written it, the newest one fading in at the end of the row. A preview: the
 * finished deck, with its pictures and any repairs, arrives with the lesson.
 */
import { useEffect, useRef } from 'react';
import { GallerySlideThumbnail } from '~/routes/present.$conversationId.$messageId/gallery-slide-canvas';
import { withDeckKit } from '~/domain/lesson-planner/deck-kit-v4';
import { DeckPicturesProvider } from '~/components/lesson-planner/slide-picture';
import { withLivePictures, type LivePicture } from '~/domain/lesson-planner/live-pictures';
import type { Slide, SlideDeck } from '~/domain/lesson-planner/slide-deck';

export type LiveDeck = {
  deck: Record<string, unknown> & { title: string };
  slides: Array<Slide | null>;
  /** Each subject's picture, found while the deck is written (Dec 3), by its picture key. */
  pictures?: Record<string, LivePicture>;
};

const THUMB_WIDTH = 112;

/** The deck so far, with a slide in its place: a slide written again (a retry) replaces the rest. */
export function withLiveSlide(current: LiveDeck | null, event: { index: number; slide: Slide; deck: LiveDeck['deck'] }): LiveDeck {
  const slides = (current?.slides ?? []).slice(0, event.index);
  while (slides.length < event.index) slides.push(null);
  slides[event.index] = event.slide;
  return { deck: event.deck, slides, ...(current?.pictures ? { pictures: current.pictures } : {}) };
}

/** A picture found for a subject: every slide that asks for it shows it (Dec 3). */
export function withLivePicture(current: LiveDeck | null, event: { key: string; picture: LivePicture }): LiveDeck | null {
  // Always after its slide; with no deck (a new turn began) it belongs to none.
  if (!current) return current;
  return { ...current, pictures: { ...(current.pictures ?? {}), [event.key]: event.picture } };
}

export function LiveDeckStrip({
  live,
  deckGallery,
  deckKitV4,
  deckKitV41,
}: {
  live: LiveDeck;
  deckGallery: boolean;
  deckKitV4: boolean;
  deckKitV41: boolean;
}) {
  const row = useRef<HTMLOListElement>(null);
  const written = live.slides.filter(Boolean).length;
  // The newest slide stays in view as the row grows.
  useEffect(() => {
    const el = row.current;
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [written]);

  if (!written) return null;
  // The deck's own pictures as they are found, on the slides that asked for
  // them (Kevin, Dec 3: "I want teachers to feel like they recognize things").
  const pictured = withLivePictures(
    { ...live.deck, slides: live.slides.filter((s): s is Slide => Boolean(s)) } as SlideDeck,
    live.pictures ?? {}
  );
  const deck = withDeckKit(pictured.deck, { deckKitV4, deckKitV41 });
  // Indexes into the deck drawn, which holds only the slides that were written.
  let drawn = -1;

  return (
    <DeckPicturesProvider pictures={pictured.pictures}>
    <div data-testid="live-deck" className="w-full max-w-[640px]">
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">
        Slides so far · {written}
      </p>
      <ol ref={row} className="flex gap-2 overflow-x-auto pb-1">
        {live.slides.map((slide, index) => {
          if (!slide) return null;
          drawn += 1;
          return (
            <li
              key={index}
              data-testid="live-slide"
              className="aspect-[16/9] w-28 shrink-0 overflow-hidden rounded-md border bg-background shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-500"
            >
              {deckGallery ? (
                <GallerySlideThumbnail deck={deck} index={drawn} width={THUMB_WIDTH} />
              ) : (
                <div className="flex h-full flex-col justify-center gap-1 px-2 py-1.5">
                  <p className="line-clamp-2 text-[10px] font-semibold leading-tight">{slide.title}</p>
                  {slide.bullets?.length ? (
                    <p className="line-clamp-2 text-[9px] leading-tight text-muted-foreground">{slide.bullets[0]}</p>
                  ) : slide.body ? (
                    <p className="line-clamp-2 text-[9px] leading-tight text-muted-foreground">{slide.body}</p>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
    </DeckPicturesProvider>
  );
}
