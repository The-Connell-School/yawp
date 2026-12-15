/**
 * Who sees the Yawp! celebration (confetti, the logo, Brian's "Yaaawp!") each
 * time they create an assignment. Free-tier teachers always have (#1034).
 * Brian (Dec 11): school (paid) teachers get it too, rolled out behind
 * `yawp-on-assignment-create` so it can go school by school.
 */
export function yawpOnAssignmentCreate(input: {
  role: string;
  plan: string | null | undefined;
  schoolFlagOn: boolean;
}): boolean {
  if (input.role !== 'TEACHER') return false;
  return input.plan === 'FREE_CLASSROOM' || input.schoolFlagOn;
}
