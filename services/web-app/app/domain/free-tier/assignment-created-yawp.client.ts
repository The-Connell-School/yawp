/**
 * The Yawp! celebration (confetti, the logo, Brian's "Yaaawp!") when a
 * teacher creates an assignment (free tier, or a school with the
 * yawp-on-assignment-create flag on). Whatever creates the assignment
 * (the new assignment page, the creation sheet on a type's page or a class)
 * calls `celebrateAssignmentCreated`; the app shell listens and draws it, so
 * it keeps playing when the page changes right after the create.
 *
 * The teacher's very first assignment is celebrated on the dashboard instead
 * (`FirstAssignmentYawpCelebration`), next to the class card it went to.
 */
export const ASSIGNMENT_CREATED_YAWP_EVENT = 'yawp:assignment-created';

function browserTarget(): EventTarget | null {
  return typeof window === 'undefined' ? null : window;
}

export function celebrateAssignmentCreated(
  target: EventTarget | null = browserTarget()
): boolean {
  if (!target) return false;
  target.dispatchEvent(new Event(ASSIGNMENT_CREATED_YAWP_EVENT));
  return true;
}

export function onAssignmentCreatedYawp(
  listener: () => void,
  target: EventTarget | null = browserTarget()
): () => void {
  if (!target) return () => {};
  target.addEventListener(ASSIGNMENT_CREATED_YAWP_EVENT, listener);
  return () => target.removeEventListener(ASSIGNMENT_CREATED_YAWP_EVENT, listener);
}
