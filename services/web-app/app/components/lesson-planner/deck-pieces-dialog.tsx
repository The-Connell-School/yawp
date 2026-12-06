/**
 * What a whole-lesson deck is built from, chosen before it is built (Kevin,
 * Dec 6: "when you build a slide deck for the whole thing... it should add the
 * parts of the lesson no? ... And if we haven't chosen pieces we need... make
 * the user select it in that moment").
 *
 * Every part of the plan, checked to go in the lesson. A part that offers
 * options needs one picked here. "Add these and build the deck" files them,
 * then the deck is built from the stack, so the deck and the lesson match.
 */
import { useEffect, useState } from 'react';
import { BookmarkCheck, Presentation } from 'lucide-react';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import {
  initialDeckPicks,
  keysToFile,
  type DeckPickerStep,
  type DeckPicks,
} from '~/domain/lesson-planner/deck-pieces';
import { cn } from '~/utils/misc';

export function DeckPiecesDialog({
  open,
  steps,
  onOpenChange,
  onBuild,
  disabled,
}: {
  open: boolean;
  steps: DeckPickerStep[];
  onOpenChange: (open: boolean) => void;
  /** The keys to file (possibly none), then build. */
  onBuild: (keys: string[]) => void;
  disabled?: boolean;
}) {
  const [picks, setPicks] = useState<DeckPicks>(() => initialDeckPicks(steps));
  // Each time it opens, it starts from what is in the lesson now.
  useEffect(() => {
    if (open) setPicks(initialDeckPicks(steps));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { keys, missing } = keysToFile(steps, picks);
  const nothingChecked = picks.checked.size === 0;

  function toggle(key: string) {
    setPicks((prev) => {
      const checked = new Set(prev.checked);
      if (checked.has(key)) checked.delete(key);
      else checked.add(key);
      return { ...prev, checked };
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="deck-pieces-dialog" className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Build the slide deck for this lesson</DialogTitle>
          <DialogDescription>
            The deck is built from what is in your lesson. Check the parts you want, and pick one where a part offers
            options.
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-1.5">
          {steps.map((step) => {
            const settledIn = step.options ? step.chosenOption !== null : step.isIn;
            const on = picks.checked.has(step.key);
            const chosen = picks.options[step.key] ?? null;
            return (
              <li
                key={step.key}
                data-testid="deck-pieces-step"
                className={cn('rounded-lg border px-3 py-2', on ? 'border-primary/40 bg-primary/[0.03]' : 'border-border')}
              >
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={on}
                    // What is already in stays in: this only adds.
                    disabled={disabled || settledIn}
                    onChange={() => toggle(step.key)}
                    className="h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1 font-medium">{step.title}</span>
                  {step.minutes !== null ? (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{step.minutes} min</span>
                  ) : null}
                  {settledIn ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                      <BookmarkCheck size={12} aria-hidden />
                      In your lesson
                    </span>
                  ) : null}
                </label>
                {step.options && on && !settledIn ? (
                  <fieldset className="mt-2 flex flex-col gap-1 pl-6">
                    <legend className={cn('mb-1 text-xs font-medium', chosen ? 'text-muted-foreground' : 'text-amber-800 dark:text-amber-300')}>
                      Pick one {step.title.toLowerCase()}
                    </legend>
                    {step.options.map((option) => (
                      <label
                        key={option.key}
                        data-testid="deck-pieces-option"
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 text-sm transition',
                          chosen === option.key ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-foreground/[0.03]'
                        )}
                      >
                        <input
                          type="radio"
                          name={`deck-pieces-${step.key}`}
                          checked={chosen === option.key}
                          disabled={disabled}
                          onChange={() =>
                            setPicks((prev) => ({ ...prev, options: { ...prev.options, [step.key]: option.key } }))
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                        />
                        <span className="min-w-0">{option.label}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}
              </li>
            );
          })}
        </ol>
        <DialogFooter className="items-center gap-2 sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {missing.length ? `Pick one for: ${missing.join(', ')}` : keys.length ? `Adds ${keys.length} ${keys.length === 1 ? 'piece' : 'pieces'} to your lesson.` : 'Everything checked is already in your lesson.'}
          </p>
          <Button
            type="button"
            data-testid="deck-pieces-build"
            disabled={disabled || missing.length > 0 || nothingChecked}
            onClick={() => onBuild(keys)}
          >
            <Presentation size={14} />
            {keys.length ? 'Add these and build the deck' : 'Build the deck'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
