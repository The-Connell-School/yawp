import { useEffect, useState, type ReactNode } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import {
  measurePasteProvenance,
  getPasteEventRanges,
  UNLINKED_PASTE_EVENT_ID,
  ALL_PASTED_TEXT_ID,
  type PasteMeasurement,
} from './provenance';
import { PasteHighlightOverlay } from './highlight-overlay';
import { cn } from '~/utils/misc';

type PasteEvent = {
  id: string;
  createdAt: string;
  textLength: number;
  sourceUrl?: string | null;
};
type Report = { events: PasteEvent[]; nextCursor: string | null };
type Props = {
  documentId?: string;
  submissionId?: string;
  contentRoot: HTMLElement | null;
  children: ReactNode;
  onSelectEvent?: () => void;
};

/** An additive teacher-only side panel. Existing comments stay mounted so an
 * in-progress reply is preserved while switching views. Authorization is checked
 * by the endpoint independently from the parent route's ordinary read scope.
 */
export function TeacherPasteReport({
  enabled,
  ...props
}: Props & { enabled: boolean }) {
  return enabled ? (
    <AuthorizedTeacherPasteReport {...props} />
  ) : (
    <>{props.children}</>
  );
}

function AuthorizedTeacherPasteReport({
  documentId,
  submissionId,
  contentRoot,
  children,
  onSelectEvent,
}: Props) {
  const [report, setReport] = useState<Report | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [measurement, setMeasurement] = useState<PasteMeasurement | null>(null);
  const hasPastedText = (measurement?.pastedCharacters ?? 0) > 0;
  const hasUnlinkedText = (measurement?.unlinkedCharacters ?? 0) > 0;
  // Earlier (pre-link) events can't point at their own text, but marked text
  // without an event link still exists; highlight that group instead.
  const highlightIdFor = (id: string | null) =>
    id && id !== ALL_PASTED_TEXT_ID && !id.startsWith('paste_')
      ? UNLINKED_PASTE_EVENT_ID
      : id;
  const versionLabel = submissionId ? 'submission' : 'draft';
  const hasRecordedEvents = (report?.events.length ?? 0) > 0;
  const hasPasteActivity = hasPastedText || hasRecordedEvents;
  const eventQuerySucceeded = report != null || forbidden;
  const showEventStatus = hasPasteActivity || loading || error;
  const query = submissionId
    ? `submissionId=${encodeURIComponent(submissionId)}`
    : `documentId=${encodeURIComponent(documentId ?? '')}`;

  useEffect(() => {
    const controller = new AbortController();
    setReport(null);
    setOpen(false);
    setError(false);
    setForbidden(false);
    setSelectedId(null);
    setLoading(true);
    fetch(`/api/teacher-paste-report?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) {
          setForbidden(true);
          return;
        }
        if (!response.ok) throw new Error('report unavailable');
        const data = (await response.json()) as Report;
        if (!controller.signal.aborted) setReport(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    if (!contentRoot) {
      setMeasurement(null);
      return;
    }
    const update = () => setMeasurement(measurePasteProvenance(contentRoot));
    update();
    const observer = new MutationObserver(update);
    observer.observe(contentRoot, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [contentRoot]);

  async function load(cursor?: string) {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(
        `/api/teacher-paste-report?${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
      );
      if (!response.ok) throw new Error('report unavailable');
      const data = (await response.json()) as Report;
      setReport((previous) =>
        cursor && previous
          ? {
              ...data,
              events: [
                ...previous.events,
                ...data.events.filter(
                  (event) =>
                    !previous.events.some(
                      (existing) => existing.id === event.id
                    )
                ),
              ],
            }
          : data
      );
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  function select(id: string) {
    setSelectedId(id);
    if (!contentRoot) return;
    onSelectEvent?.();
    requestAnimationFrame(() => {
      const ranges = getPasteEventRanges(contentRoot, highlightIdFor(id));
      const node = ranges[0]?.startContainer ?? null;
      // Graceful no-op when an event has no surviving linked text.
      // An event whose text is gone stays selected, so its row can say why
      // there is nothing to highlight instead of silently doing nothing.
      if (node && node.parentElement) {
        node.parentElement.scrollIntoView({
          block: 'center',
          behavior: 'smooth',
        });
      }
    });
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <PasteHighlightOverlay
        contentRoot={contentRoot}
        eventId={open && !forbidden ? highlightIdFor(selectedId) : null}
      />
      {!forbidden ? (
        <div
          className="flex shrink-0 border-b bg-white"
          aria-label="Teacher document panels"
        >
          <button
            type="button"
            aria-pressed={!open}
            className={`flex-1 px-2 py-3 text-xs font-semibold ${!open ? 'border-b-2 border-blue-600' : 'text-muted-foreground'}`}
            onClick={() => {
              setOpen(false);
              setSelectedId(null);
            }}
          >
            Comments
          </button>
          <button
            type="button"
            aria-label="Pasted text report"
            data-tour="doc-paste"
            aria-pressed={open}
            className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-3 text-xs font-semibold ${open ? 'border-b-2 border-blue-600' : 'text-muted-foreground'}`}
            onClick={() => setOpen(true)}
          >
            {hasPasteActivity ? (
              <TriangleAlert
                className="h-4 w-4 shrink-0 text-red-600"
                data-testid="paste-report-warning-icon"
                aria-hidden="true"
              />
            ) : (
              <CircleCheck
                className="h-4 w-4 shrink-0 text-muted-foreground"
                data-testid="paste-report-empty-icon"
                aria-hidden="true"
              />
            )}{' '}
            Pasted text
          </button>
        </div>
      ) : null}
      <div className="min-h-0 flex-1" hidden={open && !forbidden}>
        {children}
      </div>
      {open && !forbidden ? (
        <section
          className="min-h-0 flex-1 overflow-y-auto p-3 text-sm"
          data-testid="paste-report"
          aria-label="Pasted text report"
        >
          {measurement &&
          measurement.pastedCharacters === 0 &&
          !hasRecordedEvents &&
          eventQuerySucceeded ? (
            <div
              className="flex min-h-40 flex-col items-center justify-center rounded-md border border-dashed bg-muted/20 p-6 text-center"
              data-testid="paste-report-empty"
            >
              <CircleCheck
                className="h-8 w-8 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-medium">No pasted text found</p>
              <p className="mt-1 max-w-64 text-sm text-muted-foreground">
                Nothing was pasted into this {versionLabel}.
              </p>
            </div>
          ) : measurement ? (
            <div className="rounded-md border bg-muted/25 p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Pasted text
                  </p>
                  <p
                    className="mt-1 text-xl font-semibold tabular-nums"
                    data-testid="paste-report-percentage"
                  >
                    {describePastedShare(measurement, versionLabel)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Pasting events
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {report?.events.length ?? 0}
                  </p>
                </div>
              </div>
              {hasPastedText ? (
                <button
                  type="button"
                  data-testid="paste-highlight-all"
                  aria-pressed={selectedId === ALL_PASTED_TEXT_ID}
                  onClick={() =>
                    selectedId === ALL_PASTED_TEXT_ID
                      ? setSelectedId(null)
                      : select(ALL_PASTED_TEXT_ID)
                  }
                  className={cn(
                    'mt-3 w-full rounded-md border px-3 py-2 text-sm font-semibold transition',
                    selectedId === ALL_PASTED_TEXT_ID
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-border bg-background hover:bg-muted/40'
                  )}
                >
                  {selectedId === ALL_PASTED_TEXT_ID
                    ? 'Hide highlights'
                    : 'Highlight pasted text'}
                </button>
              ) : null}
              <p className="mt-3 text-sm text-muted-foreground">
                This counts text pasted in from outside Yawp! that is still in
                the {versionLabel}. Quotes students were allowed to paste count
                too, so treat this as a starting point, not proof.
              </p>
              <details className="mt-2 text-sm text-muted-foreground">
                <summary className="cursor-pointer font-medium text-foreground">
                  How this is counted
                </summary>
                <p className="mt-1">
                  Only pasted text still in the {versionLabel} counts. Text the
                  student deleted or typed over doesn&apos;t count, and neither
                  does text copied from inside Yawp!. This report can&apos;t
                  tell you who wrote the work.
                </p>
              </details>
            </div>
          ) : (
            <p className="my-3 text-sm">
              Open the document to see how much was pasted.
            </p>
          )}
          {showEventStatus ? (
            <>
              <div className="mb-2 mt-4 flex items-center justify-between gap-2">
                <h3 className="font-medium">All pasting events</h3>
                <button
                  type="button"
                  className="text-sm text-muted-foreground underline hover:text-foreground"
                  disabled={loading}
                  onClick={() => void load()}
                >
                  Refresh
                </button>
              </div>
              {error ? (
                <p role="status" className="my-2 text-sm">
                  The pasting events could not be loaded. Try Refresh.
                </p>
              ) : null}
              {loading ? (
                <p role="status" className="my-2 text-sm">
                  Loading pasting events…
                </p>
              ) : null}
              <ol className="space-y-2" role="list">
                {report?.events.map((event) => {
                  const surviving = measurement?.byEvent[event.id] ?? 0;
                  const linked = event.id.startsWith('paste_');
                  const sourceHost =
                    (linked && event.sourceUrl
                      ? (() => {
                          try {
                            const u = new URL(event.sourceUrl);
                            return u.hostname.replace(/^www\./, '');
                          } catch {
                            return null;
                          }
                        })()
                      : null) || null;
                  return (
                    <li key={event.id}>
                      <button
                        type="button"
                        data-testid={`paste-event-${event.id}`}
                        aria-pressed={selectedId === event.id}
                        onClick={() =>
                          selectedId === event.id
                            ? setSelectedId(null)
                            : select(event.id)
                        }
                        className={cn(
                          'w-full rounded-md border p-3 text-left text-sm transition',
                          selectedId === event.id
                            ? 'border-amber-500 bg-amber-50'
                            : 'border-border bg-background hover:bg-muted/40',
                          !surviving &&
                            !(!linked && hasUnlinkedText) &&
                            'opacity-80'
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2">
                            <TriangleAlert
                              className={cn(
                                'mt-0.5 h-4 w-4 shrink-0',
                                surviving || (!linked && hasUnlinkedText)
                                  ? 'text-amber-600'
                                  : 'text-muted-foreground'
                              )}
                              aria-hidden="true"
                            />
                            <div>
                              <div className="font-medium">
                                {new Date(event.createdAt).toLocaleString()}
                              </div>
                              {sourceHost ? (
                                <div className="text-xs text-muted-foreground">
                                  {`Copied from ${sourceHost}`}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {event.textLength.toLocaleString()} characters
                          </span>
                        </div>
                        <div className="mt-1 block text-muted-foreground">
                          {surviving || (!linked && hasUnlinkedText)
                            ? selectedId === event.id
                              ? 'Showing in document'
                              : 'Show in document'
                            : !measurement
                              ? 'Open the document to find this pasting event'
                              : `No longer in this ${versionLabel}`}
                        </div>
                        {selectedId === event.id &&
                        measurement &&
                        !surviving &&
                        !(!linked && hasUnlinkedText) ? (
                          <div
                            className="mt-2 block text-foreground"
                            data-testid={`paste-event-gone-${event.id}`}
                          >
                            The student deleted or typed over this text, so
                            there&apos;s nothing left to highlight.
                          </div>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
              {report?.nextCursor ? (
                <button
                  type="button"
                  className="mt-3 text-sm underline"
                  disabled={loading}
                  onClick={() => void load(report.nextCursor!)}
                >
                  Show older pasting events
                </button>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function describePastedShare(
  measurement: PasteMeasurement,
  versionLabel: string
): string {
  if (measurement.characters === 0) return 'No text yet';
  if (measurement.pastedCharacters === 0) return 'Unknown';
  // Rounded down in measurePasteProvenance, so "at least" stays true.
  if (measurement.percentage != null && measurement.percentage >= 100)
    return `All of this ${versionLabel}`;
  return `At least ${measurement.percentage}% of this ${versionLabel}`;
}
