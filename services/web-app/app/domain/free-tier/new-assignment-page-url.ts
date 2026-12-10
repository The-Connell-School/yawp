export type NewAssignmentPageHrefOptions = {
  assignmentTypeId?: string;
  classId?: string | null;
  prompt?: string | null;
  title?: string | null;
  first?: boolean;
  /** AP History library snapshot key (passed through to create API). */
  apHistoryLibraryEntryId?: string | null;
  /** Source packet library id (AP Lang Synthesis), passed to the create API. */
  sourcePacketEntryId?: string | null;
  /** Where to return after a successful create (in-app path). */
  exitTo?: string | null;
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
  const sourcePacketEntryId = input.sourcePacketEntryId?.trim();
  if (sourcePacketEntryId) {
    params.set('sourcePacketEntryId', sourcePacketEntryId);
  }
  const query = params.toString();
  return query ? `/app/assignments/new?${query}` : '/app/assignments/new';
}

/** @deprecated use buildNewAssignmentPageHref */
export const buildFreeTierNewAssignmentHref = buildNewAssignmentPageHref;
