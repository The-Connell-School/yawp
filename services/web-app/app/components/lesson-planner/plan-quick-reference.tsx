/**
 * The plan's steps at a glance, at the top of a full lesson (Kevin, Dec 6:
 * "label the steps in the plan section a quick reference... make it as a drop
 * down like hey you can look at the quick reference if you want").
 *
 * Closed by default, so it costs one line. Open, each step is a link down to
 * where it is written; adding and removing stay on the steps themselves and in
 * the list under the plan.
 */
import { BookmarkCheck, ListOrdered } from 'lucide-react';

export type QuickReferenceStep = {
  key: string;
  title: string;
  minutes: number | null;
  inLesson: boolean;
};

export function PlanQuickReference({
  steps,
  onJump,
}: {
  steps: QuickReferenceStep[];
  onJump: (key: string) => void;
}) {
  const total = steps.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
  const summary = [
    'Quick reference',
    `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`,
    total ? `${total} min` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <details data-testid="plan-quick-reference" className="lp-quick-ref group mb-3 rounded-xl border px-3 py-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
        <ListOrdered size={15} aria-hidden className="shrink-0" />
        <span>{summary}</span>
      </summary>
      <ol className="mt-1.5 flex flex-col">
        {steps.map((step, index) => (
          <li key={step.key}>
            <button
              type="button"
              data-testid="quick-ref-step"
              onClick={() => onJump(step.key)}
              className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm transition hover:bg-foreground/[0.04]"
            >
              <span className="w-5 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate">{step.title}</span>
              {step.minutes !== null ? (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{step.minutes} min</span>
              ) : null}
              {step.inLesson ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                  <BookmarkCheck size={12} aria-hidden />
                  In your lesson
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ol>
    </details>
  );
}
