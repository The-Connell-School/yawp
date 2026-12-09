/**
 * `tutor=off` starts the builder's tutor toggle off (Kevin, Dec 9): how the
 * Lesson Planner hands over a cold write, an essay students write on their
 * own. Any other value, or none, leaves the toggle at its default (on).
 */
export const TUTOR_PARAM = 'tutor';
export const TUTOR_OFF = 'off';

/** Whether a link asked for the tutor to start off. */
export function tutorOffRequested(params: URLSearchParams): boolean {
  return params.get(TUTOR_PARAM) === TUTOR_OFF;
}

export type NewAssignmentPageHrefOptions = {
  assignmentTypeId?: string;
  classId?: string | null;
  prompt?: string | null;
  title?: string | null;
  first?: boolean;
  /** AP History library snapshot key (passed through to create API). */
  apHistoryLibraryEntryId?: string | null;
  /** Where to return after a successful create (in-app path). */
  exitTo?: string | null;
  /** False starts the tutor toggle off (a cold write). Left out: the default. */
  tutorEnabled?: boolean;
};

export function buildNewAssignmentPageHref(input: NewAssignmentPageHrefOptions) {
  const params = new URLSearchParams();
  if (input.first) params.set('first', '1');
  if (input.assignmentTypeId) {
    params.set('assignmentTypeId', input.assignmentTypeId);
  }
  if (input.classId) params.set('classId', input.classId);
  const exitTo = input.exitTo?.trim();
  if (exitTo) params.set('exitTo', exitTo);
  const prompt = input.prompt?.trim();
  if (prompt) params.set('prompt', prompt);
  const title = input.title?.trim();
  if (title) params.set('title', title);
  const apHistoryLibraryEntryId = input.apHistoryLibraryEntryId?.trim();
  if (apHistoryLibraryEntryId) {
    params.set('apHistoryLibraryEntryId', apHistoryLibraryEntryId);
  }
  if (input.tutorEnabled === false) params.set(TUTOR_PARAM, TUTOR_OFF);
  const query = params.toString();
  return query ? `/app/assignments/new?${query}` : '/app/assignments/new';
}

/** @deprecated use buildNewAssignmentPageHref */
export const buildFreeTierNewAssignmentHref = buildNewAssignmentPageHref;
