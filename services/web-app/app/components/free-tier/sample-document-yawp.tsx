/**
 * The Yawp! celebration when a teacher makes a sample document (New → Sample
 * document on an assignment type page). The document page sits outside the
 * app shell, so the shell's celebration can't draw here; the create redirects
 * with `?yawp=1` (only for teachers who get it), and this plays it once and
 * drops the param so a reload doesn't play it again.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { playYawpUnlessPlaying } from '~/domain/lesson-planner/celebration';
import { LessonSetCelebration } from '~/routes/app.lesson-planner_.$conversationId.packet/v3/lesson-set-celebration';

export const SAMPLE_DOCUMENT_YAWP_PARAM = 'yawp';

export function SampleDocumentYawp() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (searchParams.get(SAMPLE_DOCUMENT_YAWP_PARAM) !== '1') return;
    playYawpUnlessPlaying();
    setShow(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(SAMPLE_DOCUMENT_YAWP_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  }, [searchParams, setSearchParams]);

  if (!show) return null;
  return (
    <div data-testid="assignment-created-yawp">
      <LessonSetCelebration onDone={() => setShow(false)} />
    </div>
  );
}
