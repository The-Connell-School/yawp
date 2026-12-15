/**
 * The Yawp! celebration when a student submits (Brian, Dec 14): confetti and
 * the logo every time, and Brian's "Yaaawp!" only when the teacher left the
 * assignment's Celebration sound switch on. The submit hook fires this after
 * the server says to (`yawpCelebration` in the submit response); the root
 * layout listens and draws it, so it keeps playing if the page changes.
 */
import type { StudentSubmitYawp } from './yawp-on-student-submit';

export const STUDENT_SUBMIT_YAWP_EVENT = 'yawp:student-submitted';

function browserTarget(): EventTarget | null {
  return typeof window === 'undefined' ? null : window;
}

export function celebrateStudentSubmit(
  celebration: StudentSubmitYawp,
  target: EventTarget | null = browserTarget()
): boolean {
  if (!target) return false;
  target.dispatchEvent(
    new CustomEvent<StudentSubmitYawp>(STUDENT_SUBMIT_YAWP_EVENT, {
      detail: { sound: celebration.sound },
    })
  );
  return true;
}

export function onStudentSubmitYawp(
  listener: (celebration: StudentSubmitYawp) => void,
  target: EventTarget | null = browserTarget()
): () => void {
  if (!target) return () => {};
  const handle = (event: Event) => {
    const detail = (event as CustomEvent<StudentSubmitYawp>).detail;
    listener({ sound: detail?.sound !== false });
  };
  target.addEventListener(STUDENT_SUBMIT_YAWP_EVENT, handle);
  return () => target.removeEventListener(STUDENT_SUBMIT_YAWP_EVENT, handle);
}

/** Reads `yawpCelebration` from a submit response; anything else is no celebration. */
export function studentSubmitYawpFromResponse(
  body: unknown
): StudentSubmitYawp | null {
  const value = (body as { yawpCelebration?: unknown } | null)?.yawpCelebration;
  if (!value || typeof value !== 'object') return null;
  return { sound: (value as { sound?: unknown }).sound !== false };
}
