/** Free-classroom assignment kinds + quotas — safe for client and server. */

/**
 * Lifetime creation caps per kind. `Infinity` means no cap: the Thesis-Driven
 * Essay is open on the free tier with no limit (Brian, Dec 2 2026). Use
 * `isUnlimitedFreeClassroomAssignmentKind` before showing a count.
 */
export const FREE_CLASSROOM_ASSIGNMENT_QUOTAS = {
  class_starter: 12,
  exit_ticket: 3,
  claim_evidence_reasoning: 3,
  five_paragraph_essay: 3,
  thesis_driven_essay: Number.POSITIVE_INFINITY,
  prewriting: 3,
  thesis_statement: 3,
} as const;

export type FreeClassroomAssignmentQuotaKind =
  keyof typeof FREE_CLASSROOM_ASSIGNMENT_QUOTAS;

/**
 * Brian (Nov 13, 2026): carousel and picker order for the free-classroom
 * bundle. The Thesis-Driven Essay (Dec 2) sits just before its two
 * standalone steps, Pre-writing and Thesis Builder. CER Paragraph sits between
 * Exit Ticket and 5-Paragraph Essay (Brian, Dec 2 2026).
 */
export const FREE_CLASSROOM_BUNDLE_KIND_ORDER = [
  'class_starter',
  'exit_ticket',
  'claim_evidence_reasoning',
  'five_paragraph_essay',
  'thesis_driven_essay',
  'prewriting',
  'thesis_statement',
] as const satisfies readonly FreeClassroomAssignmentQuotaKind[];

export const FREE_CLASSROOM_ASSIGNMENT_KINDS = [
  ...FREE_CLASSROOM_BUNDLE_KIND_ORDER,
] as FreeClassroomAssignmentQuotaKind[];

/** Kinds a free classroom may create without a cap. */
export function isUnlimitedFreeClassroomAssignmentKind(
  kind: string | null | undefined
): boolean {
  if (!kind) return false;
  const cap =
    FREE_CLASSROOM_ASSIGNMENT_QUOTAS[kind as FreeClassroomAssignmentQuotaKind];
  return cap !== undefined && !Number.isFinite(cap);
}
