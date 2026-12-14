/**
 * Draws the Yawp! celebration when a student submits (Brian, Dec 14). Mounted
 * once in the root layout, outside the page, so the confetti keeps flying if
 * the submit sends the student to another page. The sound plays only when the
 * teacher left the assignment's Celebration sound switch on.
 */
import { useEffect, useState } from 'react';
import { onStudentSubmitYawp } from '~/domain/submissions/student-submit-yawp.client';
import { playYawpUnlessPlaying } from '~/domain/lesson-planner/celebration';
import { LessonSetCelebration } from '~/routes/app.lesson-planner_.$conversationId.packet/v3/lesson-set-celebration';

export function StudentSubmitYawp() {
  // A new key for each submit, so a second submit starts a fresh burst.
  const [burst, setBurst] = useState(0);
  const [sound, setSound] = useState(true);

  useEffect(
    () =>
      onStudentSubmitYawp((celebration) => {
        if (celebration.sound) playYawpUnlessPlaying();
        setSound(celebration.sound);
        setBurst((count) => count + 1);
      }),
    []
  );

  if (!burst) return null;
  return (
    <div
      data-testid="student-submit-yawp"
      data-yawp-sound={sound ? 'on' : 'off'}
    >
      <LessonSetCelebration key={burst} onDone={() => setBurst(0)} />
    </div>
  );
}
