/**
 * The loading screen only when the wait is long (Kevin, Dec 2): "only make it
 * do the loading screens if it's going to take awhile."
 *
 * The progress bar, the sentences of what it found and the outline are for a
 * lesson or a unit being built, which takes one to three minutes. A question,
 * a small change or the question card is back in seconds, and a full loading
 * screen that flashes up and vanishes is noise. Those turns show one quiet
 * "Thinking" line instead.
 *
 * The server says at the start of a turn whether it is a build (`expect`). A
 * turn it did not call long still gets the full screen if an outline arrives
 * (the planner built after all) or it runs past the grace period, so a slow
 * turn never sits behind a line that looks stuck.
 *
 * No imports: this is read in the browser.
 */

/** How long a turn not called long may run before the full screen shows. */
export const SHORT_TURN_GRACE_MS = 12_000;

export function showLoadingScreen({
  expectLong,
  hasOutline,
  graceOver,
}: {
  /** What the server said: true a build, false a quick turn, null not said yet. */
  expectLong: boolean | null;
  /** An outline has arrived: a lesson is being written. */
  hasOutline: boolean;
  /** The turn has run past SHORT_TURN_GRACE_MS. */
  graceOver: boolean;
}): boolean {
  return expectLong === true || hasOutline || graceOver;
}
