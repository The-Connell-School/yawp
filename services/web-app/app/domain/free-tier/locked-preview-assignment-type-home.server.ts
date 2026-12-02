import { userHasPendingFreeTierTeachingLock } from './locked-preview.server';

/**
 * Brian, Nov 28: a teacher waiting on approval opens the assignment homepage
 * itself (it no longer redirects to How It Works). True means the page renders
 * locked: no creating, and How to Teach It's decks, videos and downloads stay
 * closed. The tour and "See how it works" stay open.
 */
export async function assignmentTypeHomeTeachingLocked(userId: string) {
  return userHasPendingFreeTierTeachingLock(userId);
}
