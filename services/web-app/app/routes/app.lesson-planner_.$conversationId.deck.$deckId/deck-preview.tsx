/**
 * The deck full screen, as it is in the editor now, saved or not (Kevin,
 * Dec 6: there was no way to see a slide at full size while editing it).
 *
 * The arrows, Space and Page Up/Down step through; Escape or Close goes back
 * to the slide that was showing last.
 */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import type { SlideDeck } from '~/domain/lesson-planner/slide-deck';
import { GallerySlideCanvas } from '~/routes/present.$conversationId.$messageId/gallery-slide-canvas';

export function DeckPreview({ deck, start, onClose }: { deck: SlideDeck; start: number; onClose: (index: number) => void }) {
  const last = deck.slides.length - 1;
  const [index, setIndex] = useState(() => Math.max(0, Math.min(start, last)));
  const close = useRef<HTMLButtonElement>(null);
  const at = useRef(index);
  at.current = index;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(at.current);
      else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) setIndex((i) => Math.min(i + 1, last));
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) setIndex((i) => Math.max(i - 1, 0));
      else return;
      // The studio's own keys stay out of it while the preview is up.
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      opener?.focus?.();
    };
  }, [last, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preview"
      data-testid="deck-preview"
      className="fixed inset-0 z-[60] flex flex-col bg-neutral-950 text-white"
    >
      <div className="flex items-center gap-3 px-4 py-2 text-sm">
        <span className="font-medium">Preview</span>
        <span className="text-white/60">Your edits as they are now, saved or not</span>
        <span className="ml-auto tabular-nums text-white/80">
          Slide {index + 1} of {deck.slides.length}
        </span>
        <Button
          ref={close}
          type="button"
          size="sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => onClose(index)}
        >
          <X size={15} aria-hidden />
          Close
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-4">
        <div
          className="aspect-[16/9] overflow-hidden rounded-md bg-white text-foreground shadow-2xl"
          style={{ width: 'min(calc(100vw - 2rem), calc((100vh - 7rem) * 16 / 9))' }}
        >
          <GallerySlideCanvas key={index} deck={deck} index={index} />
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 py-3">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="Previous slide"
          className="text-white hover:bg-white/10 hover:text-white"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(i - 1, 0))}
        >
          <ChevronLeft size={18} aria-hidden />
        </Button>
        <span className="text-xs text-white/60">← → to move · Esc to close</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="Next slide"
          className="text-white hover:bg-white/10 hover:text-white"
          disabled={index === last}
          onClick={() => setIndex((i) => Math.min(i + 1, last))}
        >
          <ChevronRight size={18} aria-hidden />
        </Button>
      </div>
    </div>
  );
}
