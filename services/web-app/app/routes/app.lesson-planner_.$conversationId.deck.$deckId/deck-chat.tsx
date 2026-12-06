/**
 * Ask Yawp! in the deck studio (Nov 19; Kevin, Nov 18: "speak to the whole
 * thing and have that edit the whole thing, and also go in and edit one
 * part").
 *
 * One line in, the deck in the editor changed, a short answer out with what
 * changed and Undo. With a part of a slide pointed at, the line is about that
 * part. Nothing here saves: the teacher saves the deck as they do after
 * typing on it. The lines live with the page, not in the lesson's chat.
 *
 * Revamped (Kevin, Dec 6: "the editor in the slide creator isn't good"): it
 * remembers the conversation, so an answer to its question is read as one; a
 * question comes with answers to tap; the line shows at once with Yawp! at work
 * under it; each change jumps to its slide; a failure keeps the line and offers
 * Try again; and the box to type in is the width of the panel and grows.
 * Undo takes back only what Yawp! changed, keeping what the teacher typed
 * since (and asks when it can't tell them apart), and the conversation is kept
 * for the deck in this browser, so a reload does not lose it.
 */
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, CornerDownLeft, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import type { DeckChange, DeckHistoryTurn } from '~/domain/lesson-planner/deck-command';
import { undoDeckChange } from '~/domain/lesson-planner/deck-history';
import { deckDurationMinutes, type SlideDeck } from '~/domain/lesson-planner/slide-deck';
import { cn } from '~/utils/misc';

/** The one part of a slide a line is about. */
export type DeckPointing = {
  /** The slide's number, from 1. */
  slide: number;
  field: string;
  index?: number;
  key?: string;
  /** "Slide 3, question", for the teacher. */
  label: string;
  /** Its words now. */
  text: string;
};

type Line =
  | {
      id: number;
      from: 'teacher';
      text: string;
      pointing?: string;
      status: 'sending' | 'sent' | 'failed';
      error?: string;
      about?: DeckPointing | null;
      /** From before the page was loaded. */
      earlier?: boolean;
    }
  | {
      id: number;
      from: 'yawp';
      text: string;
      changes?: DeckChange[];
      /** The deck before and after this change, for Undo; never kept past a reload. */
      before?: SlideDeck;
      after?: SlideDeck;
      undone?: boolean;
      choices?: string[];
      earlier?: boolean;
    };

/** Kept in this browser, per deck: the words, never the decks. */
const STORED_LINES = 30;
const storageKey = (deckId: string) => `yawp.deck-chat.v1.${deckId}`;

function readStoredLines(deckId: string): Line[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(storageKey(deckId)) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    const lines: Line[] = [];
    for (const item of raw.slice(-STORED_LINES)) {
      if (!item || typeof item !== 'object' || typeof item.text !== 'string') continue;
      if (item.from === 'teacher') {
        lines.push({ id: 0, from: 'teacher', text: item.text, status: 'sent', earlier: true, ...(typeof item.pointing === 'string' ? { pointing: item.pointing } : {}) });
      } else if (item.from === 'yawp') {
        lines.push({
          id: 0,
          from: 'yawp',
          text: item.text,
          earlier: true,
          ...(Array.isArray(item.changes) ? { changes: item.changes as DeckChange[] } : {}),
          ...(item.undone ? { undone: true } : {}),
          ...(Array.isArray(item.choices) ? { choices: (item.choices as unknown[]).filter((c): c is string => typeof c === 'string') } : {}),
        });
      }
    }
    return lines.map((line, index) => ({ ...line, id: -(lines.length - index) }));
  } catch {
    return [];
  }
}

function storeLines(deckId: string, lines: Line[]) {
  const kept = lines
    .filter((line) => line.from === 'yawp' || line.status === 'sent')
    .slice(-STORED_LINES)
    .map((line) =>
      line.from === 'teacher'
        ? { from: 'teacher', text: line.text, ...(line.pointing ? { pointing: line.pointing } : {}) }
        : { from: 'yawp', text: line.text, ...(line.changes ? { changes: line.changes } : {}), ...(line.undone ? { undone: true } : {}), ...(line.choices ? { choices: line.choices } : {}) }
    );
  try {
    if (kept.length) window.localStorage.setItem(storageKey(deckId), JSON.stringify(kept));
    else window.localStorage.removeItem(storageKey(deckId));
  } catch {
    // A browser that keeps nothing (private mode, full storage) still has the chat for now.
  }
}

/** What Yawp! is told of the conversation: the last few lines, each change named. */
const HISTORY_TURNS = 8;
const YOU_DECIDE = 'You decide';

function changeWords(change: DeckChange): string {
  switch (change.kind) {
    case 'removed':
      return `removed “${change.title}”`;
    case 'added':
      return `added slide ${change.slide} “${change.title}”`;
    case 'moved':
      return `moved “${change.title}” to slide ${change.slide}`;
    case 'deck':
      return `the deck’s ${change.title.toLowerCase()}`;
    default:
      return `slide ${change.slide} “${change.title}”`;
  }
}

export function deckChatHistory(lines: Line[]): DeckHistoryTurn[] {
  const turns: DeckHistoryTurn[] = [];
  for (const line of lines) {
    if (line.from === 'teacher') {
      if (line.status !== 'sent') continue;
      turns.push({ from: 'teacher', text: line.pointing ? `(about ${line.pointing}) ${line.text}` : line.text });
    } else {
      const changed = line.changes?.length ? ` (${line.undone ? 'Undone' : 'Changed'}: ${line.changes.map(changeWords).join('; ')})` : '';
      turns.push({ from: 'yawp', text: `${line.text}${changed}` });
    }
  }
  return turns.slice(-HISTORY_TURNS);
}

/** Starters that fit this deck: a deck longer than the period is offered a trim first. */
function startersFor(deck: SlideDeck, periodMinutes: number | null): string[] {
  const over = periodMinutes ? deckDurationMinutes(deck) > periodMinutes : false;
  return [
    ...(over ? [`Fit it to ${periodMinutes} minutes`] : []),
    'Fewer words on every slide',
    'Add a check for understanding',
    'Open with a stronger hook',
  ];
}

function ChangeRow({ change, onShowSlide }: { change: DeckChange; onShowSlide?: (slide: number) => void }) {
  const [what, detail] =
    change.kind === 'removed'
      ? ['Removed', `“${change.title}”`]
      : change.kind === 'added'
        ? [`New slide ${change.slide}`, change.title]
        : change.kind === 'moved'
          ? ['Moved', `“${change.title}” is now slide ${change.slide}`]
          : change.kind === 'deck'
            ? ['Deck', change.title]
            : [`Slide ${change.slide}`, `“${change.title}” changed`];
  const canShow = Boolean(onShowSlide) && change.kind !== 'removed' && change.kind !== 'deck';
  const inner = (
    <>
      <strong className="shrink-0 font-semibold">{what}</strong>
      <span className="min-w-0 flex-1">{detail}</span>
    </>
  );
  return (
    <li>
      {canShow ? (
        <button
          type="button"
          data-testid="deck-chat-change"
          onClick={() => onShowSlide!(change.slide)}
          title="Show this slide"
          className="flex w-full gap-2.5 rounded-lg border bg-muted/40 px-3 py-2 text-left transition hover:border-primary/40 hover:bg-primary/5"
        >
          {inner}
        </button>
      ) : (
        <div data-testid="deck-chat-change" className="flex gap-2.5 rounded-lg border bg-muted/40 px-3 py-2">
          {inner}
        </div>
      )}
    </li>
  );
}

export function DeckChat({
  conversationId,
  deckId,
  deck,
  periodMinutes = null,
  pointing,
  onStopPointing,
  onApply,
  onRestore,
  onShowSlide,
}: {
  conversationId: string;
  deckId: string;
  /** The deck in the editor now, saved or not. */
  deck: SlideDeck;
  /** The lesson's length, for a starter that fits the deck to it. */
  periodMinutes?: number | null;
  pointing: DeckPointing | null;
  onStopPointing: () => void;
  /** Put Yawp!'s deck in the editor. */
  onApply: (deck: SlideDeck) => void;
  /** Put a deck from before a change back. */
  onRestore: (deck: SlideDeck) => void;
  /** Show a slide, by its number from 1. */
  onShowSlide?: (slide: number) => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  // Only once the stored lines are read is anything written back.
  const [restored, setRestored] = useState(false);
  const [conflict, setConflict] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const busy = lines.some((line) => line.from === 'teacher' && line.status === 'sending');
  const nextId = useRef(1);
  const inputId = useId();
  const hintId = useId();
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // The conversation so far with this deck, from this browser.
  useEffect(() => {
    setLines(readStoredLines(deckId));
    setRestored(true);
  }, [deckId]);

  useEffect(() => {
    if (restored) storeLines(deckId, lines);
  }, [deckId, lines, restored]);

  // The newest line is always in view.
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines]);

  // The box grows with what is typed, up to about eight lines.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 192)}px`;
  }, [draft]);

  async function ask(id: number, line: string, about: DeckPointing | null, earlier: Line[]) {
    const before = deck;
    try {
      const response = await fetch('/api/domain/lesson-planner/deck-command', {
        method: 'POST',
        body: new URLSearchParams({
          conversationId,
          deckId,
          deck: JSON.stringify(deck),
          line,
          selection: about ? JSON.stringify({ slide: about.slide, field: about.field, index: about.index, key: about.key, text: about.text }) : '',
          history: JSON.stringify(deckChatHistory(earlier)),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        reply?: string;
        applied?: boolean;
        deck?: SlideDeck;
        changes?: DeckChange[];
        choices?: string[];
        error?: string;
        message?: string;
      };
      // A locked or over-budget account answers with a code and a message.
      if (!response.ok || !body.reply) throw new Error(body.message ?? body.error ?? 'Yawp! could not make that change. Try again.');
      const changed = Boolean(body.applied && body.deck);
      if (changed) onApply(body.deck!);
      const choices = !changed && Array.isArray(body.choices) ? body.choices.filter((c) => typeof c === 'string' && c.trim()).slice(0, 3) : [];
      setLines((current) => [
        ...current.map((l) => (l.id === id && l.from === 'teacher' ? { ...l, status: 'sent' as const, error: undefined } : l)),
        {
          id: nextId.current++,
          from: 'yawp',
          text: body.reply!,
          ...(changed ? { changes: body.changes ?? [], before, after: body.deck! } : {}),
          ...(choices.length >= 2 ? { choices } : {}),
        },
      ]);
      if (about) onStopPointing();
    } catch (problem) {
      setLines((current) =>
        current.map((l) => (l.id === id && l.from === 'teacher' ? { ...l, status: 'failed' as const, error: (problem as Error).message } : l))
      );
    }
  }

  function send(text: string) {
    const line = text.trim();
    if (!line || busy) return;
    const about = pointing;
    const id = nextId.current++;
    // A line that failed and was not tried again is left out of what Yawp! is told.
    const earlier = lines;
    setLines([
      ...lines,
      { id, from: 'teacher', text: line, status: 'sending', about, ...(about ? { pointing: about.label } : {}) },
    ]);
    setDraft('');
    void ask(id, line, about, earlier);
  }

  function retry(id: number) {
    const index = lines.findIndex((line) => line.id === id);
    const line = lines[index];
    if (!line || line.from !== 'teacher' || busy) return;
    setLines((current) => current.map((l) => (l.id === id && l.from === 'teacher' ? { ...l, status: 'sending' as const, error: undefined } : l)));
    void ask(id, line.text, line.about ?? null, lines.slice(0, index));
  }

  function undo(id: number, anyway = false) {
    const line = lines.find((entry) => entry.id === id);
    if (!line || line.from !== 'yawp' || !line.before) return;
    let deckBack = line.before;
    if (!anyway && line.after) {
      // Only what Yawp! changed goes back: what was typed since stays.
      const undone = undoDeckChange({ before: line.before, after: line.after, current: deck });
      if (!undone.ok) {
        setConflict(id);
        return;
      }
      deckBack = undone.deck;
    }
    setConflict(null);
    onRestore(deckBack);
    setLines((current) => [
      ...current.map((line) => (line.id === id && line.from === 'yawp' ? { ...line, undone: true } : line)),
      { id: nextId.current++, from: 'yawp', text: 'Put back as it was.' },
    ]);
  }

  // Only the newest change can be undone: an older one would take the later ones with it.
  const undoable = [...lines].reverse().find((line) => line.from === 'yawp' && line.before && !line.undone)?.id;
  const lastEarlier = [...lines].reverse().find((line) => line.earlier)?.id;
  const last = lines.at(-1);
  const starters = startersFor(deck, periodMinutes);

  return (
    <aside
      data-testid="deck-chat"
      aria-label="Ask Yawp!"
      className="flex min-h-0 flex-1 flex-col rounded-xl border bg-card min-[1400px]:sticky min-[1400px]:top-4 min-[1400px]:h-[calc(100vh-7rem)] min-[1400px]:min-h-[28rem]"
    >
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Sparkles size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Ask Yawp!</h2>
          <p className="text-xs text-muted-foreground">Change the whole deck, or click one part of a slide and ask about that.</p>
        </div>
        {lines.length && !busy ? (
          <button
            type="button"
            onClick={() => {
              setLines([]);
              setConflict(null);
            }}
            className="shrink-0 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            Start over
          </button>
        ) : null}
      </div>

      <div ref={log} role="log" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 text-sm">
        {!lines.length ? (
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground">
              Say what you want in your own words: “make it more of a thematic introduction”, “cut it to 30 minutes”, “a quiz
              question after slide 4”. Yawp! makes the change, and you can undo it.
            </p>
            {!pointing ? (
              <div className="flex flex-col items-start gap-1.5">
                {starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    data-testid="deck-chat-starter"
                    onClick={() => send(starter)}
                    className="rounded-full border px-3 py-1 text-left text-sm transition hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {lines.map((line) => (
          <Fragment key={line.id}>
          {line.from === 'teacher' ? (
            <div className="flex flex-col items-end gap-1.5">
              <div className={cn('flex max-w-[90%] flex-col gap-1.5 rounded-2xl rounded-br-md bg-primary/10 px-3 py-2', line.status === 'failed' && 'opacity-70')}>
                {line.pointing ? (
                  <span className="self-start rounded-full bg-background px-2 py-0.5 text-xs font-semibold text-primary">{line.pointing}</span>
                ) : null}
                <span className="whitespace-pre-wrap break-words">{line.text}</span>
              </div>
              {line.status === 'failed' ? (
                <div
                  role="alert"
                  data-testid="deck-chat-error"
                  className="flex max-w-[90%] items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  <span className="min-w-0 flex-1">{line.error}</span>
                  {line.id === last?.id ? (
                    <Button type="button" variant="outline" size="sm" className="h-7 shrink-0" onClick={() => retry(line.id)}>
                      <RotateCcw size={12} aria-hidden />
                      Try again
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary" aria-hidden>
                Y!
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="whitespace-pre-wrap break-words">{line.text}</p>
                {line.changes?.length ? (
                  <ul data-testid="deck-chat-changes" className={cn('flex flex-col gap-1.5', line.undone && 'line-through opacity-60')}>
                    {line.changes.map((change, index) => (
                      <ChangeRow key={index} change={change} onShowSlide={line.undone ? undefined : onShowSlide} />
                    ))}
                  </ul>
                ) : null}
                {line.before && line.id === undoable ? (
                  conflict === line.id ? (
                    <div
                      role="alertdialog"
                      aria-label="Undo Yawp!’s changes?"
                      data-testid="deck-chat-undo-conflict"
                      className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      <p>You’ve changed some of these slides since. Undoing Yawp!’s changes would take back your edits too.</p>
                      <div className="flex flex-wrap gap-1.5">
                        <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setConflict(null)}>
                          Keep my edits
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => undo(line.id, true)}>
                          Undo anyway
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Button type="button" variant="outline" size="sm" onClick={() => undo(line.id)}>
                        <RotateCcw size={13} aria-hidden />
                        Undo these changes
                      </Button>
                    </div>
                  )
                ) : null}
                {line.choices && line.id === last?.id && !busy ? (
                  <div className="flex flex-wrap gap-1.5">
                    {[...line.choices, YOU_DECIDE].map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        data-testid="deck-chat-choice"
                        onClick={() => send(choice)}
                        className={cn(
                          'rounded-full border px-3 py-1 text-sm transition hover:border-primary/50 hover:bg-primary/5 hover:text-primary',
                          choice === YOU_DECIDE ? 'border-dashed text-muted-foreground' : 'border-primary/30 text-primary'
                        )}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          )}
          {line.id === lastEarlier && lines.at(-1)?.id !== line.id ? (
            <p data-testid="deck-chat-earlier" className="border-t pt-2 text-center text-[11px] text-muted-foreground">
              Above: from before the page was opened again
            </p>
          ) : null}
          </Fragment>
        ))}
        {lastEarlier !== undefined && lines.at(-1)?.id === lastEarlier ? (
          <p data-testid="deck-chat-earlier" className="border-t pt-2 text-center text-[11px] text-muted-foreground">
            Above: from before the page was opened again. The deck may have changed since.
          </p>
        ) : null}
        {busy ? (
          <p data-testid="deck-chat-working" className="flex items-center gap-2 pl-8 text-muted-foreground">
            <Loader2 size={14} className="animate-spin" aria-hidden />
            Working on the deck…
          </p>
        ) : null}
      </div>

      <div className="border-t p-3">
        <div className={cn('flex flex-col gap-1.5 rounded-xl border bg-background p-2.5 focus-within:ring-2 focus-within:ring-primary/30', pointing && 'border-primary')}>
          {pointing ? (
            <div className="flex items-center gap-1">
              <span data-testid="deck-chat-pointing" className="min-w-0 truncate rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                Pointing at: {pointing.label}
              </span>
              <button
                type="button"
                aria-label="Stop pointing at this part"
                onClick={onStopPointing}
                className="rounded p-1 text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          ) : null}
          <label htmlFor={inputId} className="text-xs font-semibold text-muted-foreground">
            {pointing ? 'Ask about this part' : 'Ask about the whole deck'}
          </label>
          <textarea
            ref={box}
            id={inputId}
            value={draft}
            rows={3}
            maxLength={600}
            aria-describedby={hintId}
            placeholder={pointing ? 'What should change here?' : 'What should change?'}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(draft);
              }
            }}
            className="w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground/70"
          />
          <div className="flex items-center gap-2">
            <span id={hintId} data-testid="deck-chat-hint" className="flex min-w-0 flex-1 items-center gap-1 text-[11px] text-muted-foreground">
              <CornerDownLeft size={11} aria-hidden />
              Enter to send · Shift+Enter for a new line
            </span>
            <Button type="button" size="sm" aria-label="Send" className="h-8 w-8 shrink-0 rounded-full p-0" disabled={busy || !draft.trim()} onClick={() => send(draft)}>
              <ArrowUp size={16} aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
