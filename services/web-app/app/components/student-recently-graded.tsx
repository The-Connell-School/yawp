import { CheckCircle2, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import type { RecentlyGradedItem } from '~/utils/student-recently-graded.server';

function formatGradedOn(releasedAt: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(releasedAt));
}

/**
 * Student dashboard strip: work the teacher has graded and released, each
 * card opening the graded submission directly (grade, feedback and comments)
 * instead of making the student dig through the class and the document.
 */
export function StudentRecentlyGraded({
  items,
}: {
  items: RecentlyGradedItem[];
}) {
  if (items.length === 0) return null;

  return (
    <div className="mb-8 flex flex-col" data-testid="student-recently-graded">
      <p className="my-2 text-foreground/60">Recently graded</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {items.map((item) => (
          <li
            key={item.submissionId}
            // Three on a phone so the class cards stay near the top.
            className="[&:nth-child(n+4)]:hidden sm:[&:nth-child(n+4)]:block"
          >
            <Link
              to={item.href}
              data-testid="student-recently-graded-card"
              className="group flex h-full items-center gap-3 rounded-lg bg-popover p-4 shadow-sm ring-1 ring-black/5 transition-shadow hover:shadow-md"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[hsl(150_40%_92%)] px-2 py-0.5 text-xs font-medium text-[hsl(150_40%_25%)]">
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  Graded {formatGradedOn(item.releasedAt)}
                </span>
                <h4 className="truncate text-base font-semibold tracking-tight text-foreground">
                  {item.title}
                </h4>
                <p className="truncate text-xs text-muted-foreground">
                  {[item.classLabel, item.assignmentTypeTitle]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="text-xs font-medium text-primary group-hover:underline">
                  See your grade and feedback
                </p>
              </div>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
