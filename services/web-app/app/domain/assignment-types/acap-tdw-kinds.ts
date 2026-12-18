/**
 * The ACAP Text-Dependent Writing kinds (Dec 18, 2026), kept apart from the
 * pack text so client code can check a kind without bundling the Tutor and
 * Grading Assistant text. A test keeps this list equal to the seeded types.
 */
export const ACAP_TDW_ASSIGNMENT_TYPE_KINDS = [
  'acap_tdw_argument_g6',
  'acap_tdw_argument_g7',
  'acap_tdw_argument_g8',
  'acap_tdw_informative',
  'acap_tdw_narrative',
  'acap_practice_argument_g6',
  'acap_practice_argument_g7',
  'acap_practice_argument_g8',
  'acap_practice_informative',
  'acap_practice_narrative',
] as const;

/** New ACAP assignments open at 10 points, the state's 4-4-2. */
export const ACAP_TDW_DEFAULT_POINT_VALUE = 10;

export function isAcapTdwAssignmentTypeKind(kind: string | null | undefined): boolean {
  return Boolean(
    kind && (ACAP_TDW_ASSIGNMENT_TYPE_KINDS as readonly string[]).includes(kind)
  );
}
