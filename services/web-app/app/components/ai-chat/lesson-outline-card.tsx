/**
 * The outline first (Kevin, Dec 1). About ten seconds into a two-minute wait,
 * the shape of the lesson: its title, one line on what students do, and the
 * steps with their minutes (or a unit's days). While the full lesson is being
 * written it says so; when it is ready, the teacher opens it from here, at the
 * top or at any step.
 */
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '~/components/ui/button';

export type LessonOutlineView = {
  title: string;
  summary?: string;
  unit?: boolean;
  steps: Array<{ title: string; minutes?: number }>;
};

export function LessonOutlineCard({
  outline,
  ready,
  onOpen,
}: {
  outline: LessonOutlineView;
  /** The full lesson has arrived and can be opened. */
  ready: boolean;
  /** Open the full lesson, at a step when one is given. */
  onOpen?: (step?: string) => void;
}) {
  const total = outline.steps.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
  return (
    <div data-testid="lesson-outline" className="w-full max-w-2xl rounded-xl border border-primary/20 bg-primary/[0.03] p-4 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">{outline.unit ? 'The shape of the unit' : 'The shape of the lesson'}</p>
      <h3 className="mt-1 text-base font-semibold text-foreground">{outline.title}</h3>
      {outline.summary ? <p className="mt-1 text-muted-foreground">{outline.summary}</p> : null}
      <ol className="mt-3 space-y-1">
        {outline.steps.map((step, index) => (
          <li key={`${index}-${step.title}`} className="flex items-baseline gap-2">
            <span className="w-5 shrink-0 text-right text-xs text-muted-foreground">{outline.unit ? `${index + 1}` : `${index + 1}.`}</span>
            {ready && onOpen ? (
              <button
                type="button"
                data-testid="lesson-outline-step"
                onClick={() => onOpen(step.title)}
                className="text-left text-link underline-offset-2 hover:underline"
              >
                {outline.unit ? `Day ${index + 1}: ` : ''}
                {step.title}
              </button>
            ) : (
              <span className="text-foreground">
                {outline.unit ? `Day ${index + 1}: ` : ''}
                {step.title}
              </span>
            )}
            {step.minutes ? <span className="text-xs text-muted-foreground">{step.minutes} min</span> : null}
          </li>
        ))}
      </ol>
      {total && !outline.unit ? <p className="mt-2 text-xs text-muted-foreground">{total} minutes</p> : null}
      <div className="mt-4">
        {ready && onOpen ? (
          <Button type="button" data-testid="lesson-outline-open" onClick={() => onOpen()} className="gap-1.5">
            {outline.unit ? 'See the full unit' : 'See the full lesson'}
            <ArrowRight size={15} aria-hidden />
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-muted-foreground" role="status">
            <Loader2 size={15} className="animate-spin" aria-hidden />
            {outline.unit ? 'Writing the full unit…' : 'Writing the full lesson…'}
          </p>
        )}
      </div>
    </div>
  );
}
