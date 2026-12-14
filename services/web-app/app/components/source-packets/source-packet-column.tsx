import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Maximize2,
  Minimize2,
  Underline as UnderlineIcon,
  X,
} from 'lucide-react';
import { SourceBody, type SelectRange } from '~/components/dbq/source-body';
import type { MarkKind, TextMark } from '~/components/dbq/types';
import type {
  SourcePacket,
  SourcePacketSource,
} from '~/domain/source-packets/source-packet';
import { cn } from '~/utils/misc';

/**
 * The sources column beside the essay (Brian, Dec 10, 2026): tabs across the
 * top, one source at a time, full screen, and a collapse that leaves the essay
 * where it is. Students can highlight and underline; their notes go in their
 * own document. Marks are kept in this browser, per document.
 *
 * Ported from the AP History DBQ workspace (components/dbq), which only ever
 * ran in the classic editor. Used for every assignment type that has sources.
 */

const PROMPT_TAB = 'prompt';

export function sourceMarksStorageKey(storageKey: string) {
  return `yawp:source-marks:${storageKey}`;
}

export function readStoredSourceMarks(storageKey: string): TextMark[] {
  try {
    const raw = window.localStorage.getItem(sourceMarksStorageKey(storageKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (m) =>
            m &&
            typeof m.id === 'string' &&
            typeof m.sourceId === 'string' &&
            (m.kind === 'highlight' || m.kind === 'underline') &&
            Number.isFinite(m.start) &&
            Number.isFinite(m.end)
        )
      : [];
  } catch {
    return [];
  }
}

function writeStoredSourceMarks(storageKey: string, marks: TextMark[]) {
  try {
    window.localStorage.setItem(
      sourceMarksStorageKey(storageKey),
      JSON.stringify(marks)
    );
  } catch {
    // Storage full or blocked: marks last for this visit only.
  }
}

function shortTitle(title: string) {
  return title.length > 28 ? `${title.slice(0, 27).trimEnd()}…` : title;
}

export function SourcePacketColumn({
  packet,
  storageKey,
  className,
  defaultCollapsed = false,
  collapsible = true,
}: {
  packet: SourcePacket;
  /** Keys the student's highlights, usually the document id. */
  storageKey: string;
  className?: string;
  defaultCollapsed?: boolean;
  /** Off inside a side rail that has its own tabs. */
  collapsible?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<string>(PROMPT_TAB);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [fullScreen, setFullScreen] = useState(false);
  const [marks, setMarks] = useState<TextMark[]>([]);

  useEffect(() => {
    setMarks(readStoredSourceMarks(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (!fullScreen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setFullScreen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [fullScreen]);

  const updateMarks = useCallback(
    (next: (prev: TextMark[]) => TextMark[]) => {
      setMarks((prev) => {
        const value = next(prev);
        writeStoredSourceMarks(storageKey, value);
        return value;
      });
    },
    [storageKey]
  );

  const activeSource = packet.sources.find((s) => s.key === activeTab) ?? null;
  // A one-source packet (Rhetorical Analysis) is "the passage": no letters.
  const isPassage = packet.sources.length === 1;
  const noun = isPassage ? 'passage' : 'sources';
  const Noun = isPassage ? 'Passage' : 'Sources';

  if (collapsed && collapsible && !fullScreen) {
    return (
      <aside
        data-testid="source-packet-column"
        data-collapsed="true"
        className={cn(
          'flex h-full w-11 shrink-0 flex-col items-center gap-2 border-l bg-background py-3',
          className
        )}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={`Show ${noun}`}
          title={`Show ${noun}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground transition hover:border-primary hover:text-primary"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground [writing-mode:vertical-rl]">
          {Noun}
        </span>
      </aside>
    );
  }

  return (
    <aside
      data-testid="source-packet-column"
      data-collapsed="false"
      role={fullScreen ? 'dialog' : undefined}
      aria-modal={fullScreen ? 'true' : undefined}
      aria-label={fullScreen ? `${Noun}, full screen` : Noun}
      className={cn(
        'flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-l bg-background',
        fullScreen
          ? 'fixed inset-0 z-50 w-auto border-0'
          : 'w-[min(440px,34vw)]',
        className
      )}
    >
      <header className="shrink-0 border-b">
        <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
          <h2 className="text-sm font-semibold">{Noun}</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFullScreen((v) => !v)}
              aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
              aria-pressed={fullScreen}
              title={fullScreen ? 'Exit full screen' : 'Full screen'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border text-muted-foreground transition hover:border-primary hover:text-primary"
            >
              {fullScreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            {fullScreen || !collapsible ? null : (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label={`Hide ${noun}`}
                title={`Hide ${noun}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border text-muted-foreground transition hover:border-primary hover:text-primary"
              >
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
        <div
          role="tablist"
          aria-label={Noun}
          className="flex items-center gap-1 overflow-x-auto px-2 pb-2"
        >
          <SourceTab
            id={PROMPT_TAB}
            label="Prompt"
            badge={null}
            title="Prompt"
            active={activeTab === PROMPT_TAB}
            onSelect={setActiveTab}
          />
          {packet.sources.map((source) => (
            <SourceTab
              key={source.key}
              id={source.key}
              label={
                isPassage
                  ? `Passage: ${source.title}`
                  : `Source ${source.label}: ${source.title}`
              }
              badge={isPassage ? null : source.label}
              title={isPassage ? 'Passage' : shortTitle(source.title)}
              active={activeTab === source.key}
              onSelect={setActiveTab}
            />
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className={cn(fullScreen && 'mx-auto max-w-3xl')}>
          {activeSource ? (
            <SourceView
              source={activeSource}
              isPassage={isPassage}
              marks={marks.filter((m) => m.sourceId === activeSource.key)}
              onAddMark={(kind, range) =>
                updateMarks((prev) => [
                  ...prev,
                  {
                    id: `mark-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    sourceId: activeSource.key,
                    kind,
                    start: range.start,
                    end: range.end,
                    quote: range.quote,
                    note: '',
                    createdAt: Date.now(),
                  },
                ])
              }
              onRemoveMark={(id) =>
                updateMarks((prev) => prev.filter((m) => m.id !== id))
              }
            />
          ) : (
            <PromptView
              packet={packet}
              isPassage={isPassage}
              onOpenSource={setActiveTab}
            />
          )}
        </div>
      </div>
    </aside>
  );
}

function SourceTab({
  id,
  label,
  badge,
  title,
  active,
  onSelect,
}: {
  id: string;
  label: string;
  badge: string | null;
  title: string;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={label}
      title={label}
      onClick={() => onSelect(id)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
      )}
    >
      {badge ? (
        <span
          className={cn(
            'inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold',
            active
              ? 'bg-primary-foreground text-primary'
              : 'bg-primary/10 text-primary'
          )}
        >
          {badge}
        </span>
      ) : null}
      <span className={cn(badge && 'hidden max-w-[110px] truncate xl:inline')}>
        {title}
      </span>
    </button>
  );
}

function PromptView({
  packet,
  isPassage,
  onOpenSource,
}: {
  packet: SourcePacket;
  isPassage: boolean;
  onOpenSource: (key: string) => void;
}) {
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      <p className="whitespace-pre-line">{packet.introduction}</p>
      <p className="whitespace-pre-line font-medium">{packet.task}</p>
      <ul className="space-y-1 text-[13px]">
        {packet.sources.map((source) => (
          <li key={source.key}>
            <button
              type="button"
              onClick={() => onOpenSource(source.key)}
              className="text-left text-link hover:text-link-hover hover:underline"
            >
              {isPassage
                ? `Read the passage: ${source.title}`
                : `Source ${source.label} (${source.title})`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceView({
  source,
  isPassage,
  marks,
  onAddMark,
  onRemoveMark,
}: {
  source: SourcePacketSource;
  isPassage: boolean;
  marks: TextMark[];
  onAddMark: (kind: MarkKind, range: SelectRange) => void;
  onRemoveMark: (id: string) => void;
}) {
  const [pending, setPending] = useState<SelectRange | null>(null);
  const [activeMarkId, setActiveMarkId] = useState<string | null>(null);

  useEffect(() => {
    setPending(null);
    setActiveMarkId(null);
  }, [source.key]);

  const activeMark = useMemo(
    () => marks.find((m) => m.id === activeMarkId) ?? null,
    [marks, activeMarkId]
  );

  return (
    <article className="space-y-3">
      <div className="flex items-start gap-2">
        {isPassage ? null : (
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {source.label}
          </span>
        )}
        <h3 className="pt-1 text-sm font-semibold">{source.title}</h3>
      </div>
      <p className="text-[13px] italic text-muted-foreground">
        {source.introLine}
      </p>

      {source.mediaType === 'image' && source.imageUrl ? (
        <figure className="space-y-1.5">
          <img
            src={source.imageUrl}
            alt={source.imageAlt ?? source.title}
            className="w-full rounded-md border bg-white object-contain"
          />
          {source.caption ? (
            <figcaption className="text-[12px] text-muted-foreground">
              {source.caption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {source.body.trim() ? (
        <>
          {pending ? (
            <div
              role="toolbar"
              aria-label="Mark the selected text"
              className="sticky top-0 z-10 flex items-center gap-1 rounded-md border bg-background/95 p-1 shadow-sm backdrop-blur"
            >
              <MarkButton
                label="Highlight"
                icon={<Highlighter size={13} />}
                onClick={() => {
                  onAddMark('highlight', pending);
                  setPending(null);
                }}
              />
              <MarkButton
                label="Underline"
                icon={<UnderlineIcon size={13} />}
                onClick={() => {
                  onAddMark('underline', pending);
                  setPending(null);
                }}
              />
              <MarkButton
                label="Cancel"
                icon={<X size={13} />}
                onClick={() => setPending(null)}
              />
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Select text to highlight or underline it. Take your notes in your
              document.
            </p>
          )}
          <SourceBody
            body={source.body}
            marks={marks}
            onSelect={setPending}
            activeMarkId={activeMarkId}
            onClickMark={setActiveMarkId}
            className="text-[14px] leading-relaxed"
          />
          {activeMark ? (
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-muted-foreground">
                {activeMark.kind === 'highlight' ? 'Highlighted' : 'Underlined'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onRemoveMark(activeMark.id);
                  setActiveMarkId(null);
                }}
                className="text-link hover:text-link-hover hover:underline"
              >
                Remove
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      <p className="border-t pt-2 text-[12px] text-muted-foreground">
        {source.citation}
      </p>
    </article>
  );
}

function MarkButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] hover:bg-muted"
    >
      {icon}
      {label}
    </button>
  );
}
