/**
 * A short writing exercise the planner offered, with a way to actually assign
 * it.
 *
 * The prompt used to arrive as a blockquote with a sentence explaining that it
 * was not from the library. A teacher does not need the provenance; they need
 * the exercise in front of their class tomorrow. So the prompt is shown as
 * students would read it, and the button underneath opens the right assignment
 * sheet with it already filled in.
 *
 * Right is the operative word. Yawp has two of these and they are graded
 * differently: a Class Starter is marked on engagement alone, a Daily Pages
 * entry on depth and clarity as well. Filing a three-minute starter as Daily
 * Pages marks a kid down for reflection nobody asked them for, so the card
 * says which one it is and sends it where it belongs.
 */
import { Link } from 'react-router';
import { Button } from '~/components/ui/button';
import { CreatedInYawp } from '~/components/lesson-planner/created-in-yawp';
import { withPiece } from '~/domain/lesson-planner/stack-create-link';
import { Check, ListPlus, PenLine, Plus, Repeat } from 'lucide-react';
import { MORE_OPTIONS_LABEL } from '~/domain/lesson-planner/more-options';
import { cn } from '~/utils/misc';
import {
  dailyPagesCreateHref,
  WRITING_EXERCISE_LABELS,
  type DailyPagesExercise,
} from '~/domain/lesson-planner/daily-pages-block';

export function DailyPagesCard({
  exercise,
  assignmentTypeId,
  classStarterTypeId = null,
  conversationId,
  added = false,
  onToggle,
  onReplace,
  onMoreOptions = null,
  disabled = false,
  created = null,
  pieceRef = null,
  optionCard = false,
}: {
  exercise: DailyPagesExercise;
  /** Null when this org does not have Daily Pages — then it is just a prompt. */
  assignmentTypeId: string | null;
  /**
   * Null for the many orgs that never made a Class Starter type. A starter
   * then falls back to Daily Pages, and the button says so rather than
   * pretending it is creating something else.
   */
  classStarterTypeId?: string | null;
  /** Travels with the teacher so they can get back to this lesson. */
  conversationId?: string | null;
  /** Whether this prompt is already in the lesson's stack. */
  added?: boolean;
  /**
   * Files or removes this one prompt (Brian's review, B1): a teacher may want
   * the opener and not the exit ticket, so each piece gets its own choice.
   * Absent: no stack button, as before.
   */
  onToggle?: (added: boolean) => void;
  /**
   * Set on the options a swap offered (Brian's run 2, E1): put this one in
   * the stack in place of the class starter already there.
   */
  onReplace?: (() => void) | null;
  /**
   * The one prompt a lesson offered (Kevin, Dec 9; lesson_planner_one_starter):
   * asks the planner for two more. Absent: no button.
   */
  onMoreOptions?: (() => void) | null;
  disabled?: boolean;
  /** Created in Yawp! from this piece, in the chat or the stack (Brian's run 3, item 4). */
  created?: { href: string } | null;
  /**
   * This card's piece, "b:<messageId>:<blockKey>", filed or not, so creating
   * it is recorded once for the chat and the stack (Oct 24 handoff, task 1).
   */
  pieceRef?: string | null;
  /** Class-starter option in Brian's grid — prompt and Add only. */
  optionCard?: boolean;
}) {
  const isStarter = exercise.kind === 'class-starter';
  const targetTypeId =
    (isStarter ? classStarterTypeId : null) ?? assignmentTypeId;
  // What the button will actually create, which is not always what the
  // planner offered.
  const targetLabel =
    isStarter && classStarterTypeId
      ? WRITING_EXERCISE_LABELS['class-starter']
      : WRITING_EXERCISE_LABELS['daily-pages'];

  return (
    <div
      data-testid="daily-pages-card"
      data-exercise-kind={exercise.kind}
      data-added={added ? 'true' : 'false'}
      className={cn(
        optionCard
          ? 'lp-daily-option'
          : 'mt-3 overflow-hidden rounded-xl border border-primary/25 bg-primary/[0.03]'
      )}
    >
      <div className={cn('flex items-center gap-2 border-b border-primary/15 px-4 py-2.5', optionCard && 'sr-only')}>
        <PenLine size={15} className="shrink-0 text-primary" />
        <span className="text-sm font-medium">
          {/* Never "warm-up" for Daily Pages: the opening minutes are what a
              Class Starter is for, and the two are graded differently. */}
          {isStarter
            ? `${WRITING_EXERCISE_LABELS['class-starter']} — opens the period`
            : `${WRITING_EXERCISE_LABELS['daily-pages']} — graded reflection`}
        </span>
      </div>

      <blockquote className="whitespace-pre-wrap border-l-2 border-primary/40 px-4 py-3.5 text-sm leading-relaxed text-foreground/90">
        {exercise.prompt}
      </blockquote>

      {targetTypeId || onToggle || onMoreOptions ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-primary/15 bg-primary/[0.04] px-4 py-2.5">
          {onToggle ? (
            <Button
              type="button"
              size="sm"
              wrap
              variant={added ? 'default' : 'outline-primary'}
              disabled={disabled}
              onClick={() => onToggle(!added)}
              data-testid="daily-pages-stack-toggle"
              title={added ? 'Click to remove from stack' : undefined}
            >
              {added ? <Check size={14} /> : <Plus size={14} />}
              {added ? 'In your lesson' : 'Add to lesson'}
            </Button>
          ) : null}
          {onReplace ? (
            <Button
              type="button"
              size="sm"
              wrap
              variant="outline-primary"
              disabled={disabled || added}
              onClick={onReplace}
              data-testid="daily-pages-replace"
            >
              <Repeat size={14} />
              Replace existing {isStarter ? 'class starter' : 'Short Response prompt'} with
              this one
            </Button>
          ) : null}
          {created ? (
            <CreatedInYawp href={created.href} />
          ) : targetTypeId ? (
          <Button asChild size="sm" wrap data-testid="daily-pages-create">
            <Link
              to={withPiece(
                dailyPagesCreateHref(targetTypeId, exercise.prompt, conversationId),
                pieceRef
              )}
            >
              {onReplace
                ? `Create ${targetLabel === 'Class Starter' ? 'class starter' : 'Short Response'} assignment`
                : `Create this ${targetLabel} exercise for your class`}
            </Link>
          </Button>
          ) : null}
          {onMoreOptions ? (
            <Button
              type="button"
              size="sm"
              wrap
              variant="ghost"
              disabled={disabled}
              onClick={onMoreOptions}
              data-testid="daily-pages-more"
              className="text-primary"
            >
              <ListPlus size={14} />
              {MORE_OPTIONS_LABEL}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
