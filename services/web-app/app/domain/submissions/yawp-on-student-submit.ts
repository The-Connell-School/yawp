/**
 * Brian (Dec 14): when a student submits, the Yawp! celebration (confetti and
 * the logo) always plays. The teacher's "Celebration sound" switch in the
 * assignment builder decides only whether Brian's "Yaaawp!" plays with it.
 *
 * Rolled out behind `yawp-on-student-submit`; free-tier classes always get it,
 * as free-tier teachers always get the celebration on create.
 *
 * Returns what the submit response tells the student's browser to play, or
 * null for no celebration.
 */
export type StudentSubmitYawp = { sound: boolean };

export function yawpOnStudentSubmit(input: {
  role: string;
  plan: string | null | undefined;
  /** A teacher's "Try it" preview document submits like student work. */
  isTeacherPreview: boolean;
  schoolFlagOn: boolean;
  /** The assignment's switch; null when the document has no assignment. */
  celebrationSoundEnabled: boolean | null | undefined;
}): StudentSubmitYawp | null {
  const submitsAsStudent = input.role === 'STUDENT' || input.isTeacherPreview;
  if (!submitsAsStudent) return null;
  if (input.plan !== 'FREE_CLASSROOM' && !input.schoolFlagOn) return null;
  return { sound: input.celebrationSoundEnabled !== false };
}
