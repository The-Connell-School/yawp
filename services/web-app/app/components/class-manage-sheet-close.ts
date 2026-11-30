/**
 * The edit sheet stays mounted, and its fetcher keeps the last successful
 * response. Closing whenever that response is still sitting there makes the
 * next Edit Class open and shut immediately.
 */
export function classManageSheetShouldClose({
  awaitingResult,
  state,
  hasData,
  hasError,
}: {
  /** True only after this opening of the sheet submitted the form. */
  awaitingResult: boolean;
  state: string;
  hasData: boolean;
  hasError: boolean;
}) {
  return awaitingResult && state === 'idle' && hasData && !hasError;
}
