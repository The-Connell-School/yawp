/**
 * The assignment builders' "Celebration sound" switch (Brian, Dec 14): when a
 * student submits, the Yawp! celebration always plays, and this decides
 * whether Brian's "Yaaawp!" plays with it.
 *
 * Returns the Prisma data to spread into an assignment create or update.
 * A form that doesn't send the switch (an older caller, or a school without
 * yawp-on-student-submit, where builders hide it) writes nothing: a new
 * assignment gets the column default (on) and an edit keeps what was stored.
 * Only an explicit off turns the sound off; a garbled value leaves it on.
 */
export function celebrationSoundData(
  formData: FormData
): { celebrationSoundEnabled?: boolean } {
  const raw = formData
    .getAll('celebrationSoundEnabled')
    .map((value) => value.toString().trim().toLowerCase())
    .filter(Boolean)
    .at(-1);
  if (!raw) return {};
  return {
    celebrationSoundEnabled: !['false', 'off', '0', 'no'].includes(raw),
  };
}
