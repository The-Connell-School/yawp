/**
 * Draws the Yawp! celebration each time a teacher who has it (free tier, or a
 * school with yawp-on-assignment-create on) creates an
 * assignment. It lives in the app shell, outside the page, so the confetti
 * keeps flying while the builder hands off to the next page.
 */
import { useEffect, useState } from 'react';
import { useRouteLoaderData } from 'react-router';
import { onAssignmentCreatedYawp } from '~/domain/free-tier/assignment-created-yawp.client';
import { playYawpUnlessPlaying } from '~/domain/lesson-planner/celebration';
import { LessonSetCelebration } from '~/routes/app.lesson-planner_.$conversationId.packet/v3/lesson-set-celebration';

export function AssignmentCreatedYawp() {
  // A new key for each create, so a second assignment starts a fresh burst.
  const [burst, setBurst] = useState(0);

  useEffect(
    () =>
      onAssignmentCreatedYawp(() => {
        playYawpUnlessPlaying();
        setBurst((count) => count + 1);
      }),
    []
  );

  if (!burst) return null;
  return (
    <div data-testid="assignment-created-yawp">
      <LessonSetCelebration key={burst} onDone={() => setBurst(0)} />
    </div>
  );
}

/** True for a teacher who gets the celebration: free tier, or a school with the flag on (set by the app shell). */
export function useYawpOnAssignmentCreate() {
  return Boolean(
    useRouteLoaderData<{ yawpOnAssignmentCreate?: boolean }>('routes/app')
      ?.yawpOnAssignmentCreate
  );
}
