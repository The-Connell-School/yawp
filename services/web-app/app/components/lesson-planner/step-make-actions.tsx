/**
 * A handout or slides for one part of the lesson (Kevin, Dec 6: "the way we
 * offer build class starter... doesn't it make sense to offer something like
 * that for the context piece... build a handout, or build a slide deck").
 *
 * Slides ask first whether they are for this part or for the whole lesson:
 * "if they want a slide deck for a specific activity make a pop ask them if
 * they want a slide deck for that part of the lesson or for the whole lesson".
 */
import { useEffect, useRef, useState } from 'react';
import { FileText, Presentation } from 'lucide-react';
import { Button } from '~/components/ui/button';

export function StepMakeActions({
  title,
  onHandout,
  onSlidesThisPart,
  onSlidesWholeLesson,
  disabled,
}: {
  title: string;
  onHandout: () => void;
  onSlidesThisPart: () => void;
  onSlidesWholeLesson: () => void;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The question closes on Escape or a click anywhere else.
  useEffect(() => {
    if (!asking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAsking(false);
    };
    const onPointer = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setAsking(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [asking]);

  const choose = (then: () => void) => () => {
    setAsking(false);
    then();
  };

  return (
    <div ref={box} data-testid="step-make-actions" className="lp-step-make relative mt-2 flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline-primary"
        className="btn--wrap"
        data-testid="step-make-handout"
        disabled={disabled}
        onClick={onHandout}
        aria-label={`Make a handout for ${title}`}
      >
        <FileText size={13} />
        Make a handout for this part
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline-primary"
        className="btn--wrap"
        data-testid="step-make-slides"
        disabled={disabled}
        aria-expanded={asking}
        aria-haspopup="dialog"
        onClick={() => setAsking((open) => !open)}
      >
        <Presentation size={13} />
        Make slides
      </Button>
      {asking ? (
        <div
          role="dialog"
          aria-label="Slides for which part?"
          data-testid="step-slides-scope"
          className="absolute left-0 top-full z-20 mt-1.5 w-72 rounded-xl border bg-background p-3 shadow-lg"
        >
          <p className="mb-2 text-sm font-medium">Slides for just this part, or the whole lesson?</p>
          <div className="flex flex-col gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline-primary"
              className="btn--wrap justify-start"
              data-testid="step-slides-this-part"
              onClick={choose(onSlidesThisPart)}
            >
              Just this part
            </Button>
            <Button
              type="button"
              size="sm"
              className="btn--wrap justify-start"
              data-testid="step-slides-whole-lesson"
              onClick={choose(onSlidesWholeLesson)}
            >
              The whole lesson
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
