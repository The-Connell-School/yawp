/**
 * The deck studio (Nov 19; Brian, Nov 18: "teachers edit a deck directly on
 * the slide, the way they would in Google Slides or PowerPoint … no long list
 * of form fields under the slide").
 *
 * For a deck drawn in Lesson Deck Kit v4 or v4.1, behind
 * `lesson_planner_deck_studio`. The teacher clicks the words on the slide and
 * types; the kit lays the slide out again around them, so the design holds.
 * Enter adds a list line, Backspace on an empty one removes it, and a click
 * on the slide's picture swaps it. Notes and minutes sit in one strip under
 * the slide. The fields are still there, under "More options", closed.
 *
 * Saving is the editor's: the same hidden field, the same action.
 *
 * Kevin, Dec 6: one Undo and Redo for everything done here (typing, slides
 * moved or deleted, Yawp!'s changes), with Ctrl/Cmd+Z off the text boxes;
 * leaving with unsaved changes asks first; the arrows move between slides;
 * Preview shows the deck full screen as it is now; and under 1400px the slide
 * gets the room while Ask Yawp! opens as a drawer.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Form, Link, useBeforeUnload, useBlocker } from 'react-router';
import { ChevronLeft, Loader2, Play, Redo2, Save, Sparkles, Undo2, X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { UnsavedChangesDialog } from '~/components/unsaved-changes-dialog';
import { DeckPicturesProvider } from '~/components/lesson-planner/slide-picture';
import { useActiveTime } from '~/components/lesson-planner/use-active-time';
import { slideSteps, withSlideFocus } from '~/domain/lesson-planner/context-slides';
import { deleteSlide, updateSlide, withoutSlidePicture, withSlidePicture } from '~/domain/lesson-planner/deck-edit';
import type { KitV4Source } from '~/domain/lesson-planner/deck-kit-v4';
import {
  applySlideText,
  insertSlideListItem,
  removeSlideListItem,
  sourceKey,
  sourceLabel,
  sourceText,
} from '~/domain/lesson-planner/deck-on-slide';
import {
  emptyDeckHistory,
  recordDeckStep,
  redoDeckStep,
  restoreSlide,
  undoDeckStep,
  type DeckHistory,
} from '~/domain/lesson-planner/deck-history';
import type { DeckPicture, DeckPictures } from '~/domain/lesson-planner/deck-pictures';
import type { Slide, SlideDeck } from '~/domain/lesson-planner/slide-deck';
import { GALLERY_FONTS_HREF, GallerySlideCanvas } from '~/routes/present.$conversationId.$messageId/gallery-slide-canvas';
import type { KitV4SlideEdit } from '~/routes/present.$conversationId.$messageId/kit-v4-slide-canvas';
import { cn } from '~/utils/misc';
import { DeckChat, type DeckPointing } from './deck-chat';
import { DeckPreview } from './deck-preview';
import { DeletedSlideToast, SlideFields, SlideRail, uploadSlidePicture } from './editor-parts';

/** A map slide's places as Yawp! found them, so a wrong match shows. */
function mapNote(slide: Slide): string {
  const places = slide.places ?? [];
  const found = places.filter((place) => place.found).map((place) => place.found);
  const missing = places.filter((place) => place.lat === undefined).map((place) => place.label ?? place.name);
  return [
    found.length ? `On the map: ${found.join('; ')}.` : null,
    missing.length ? `Not found: ${missing.join(', ')}. Rename to a nearby town, or add where it is (“Salinas, California”).` : null,
    'Borders are today’s.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** How long a deleted slide can still be brought back. */
const UNDO_MS = 8000;

/** How an edit goes into the studio's history: a step of its own, typing that runs on (`group`), or none. */
type StepOptions = { label?: string; group?: string } | null;

/** A key that belongs to whatever is being typed in, not to the studio. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], [role="alertdialog"]'));
}

export type DeckStudioProps = {
  conversationId: string;
  deckId: string;
  lessonTitle: string;
  deck: SlideDeck;
  returnTo: string;
  periodMinutes: number | null;
  pictures: DeckPictures;
  pictureUploads: boolean;
  activeTime: boolean;
  /** Ask Yawp! beside the slide (`lesson_planner_deck_chat`). */
  chat: boolean;
  /** Why the last save was turned down. */
  error: string | null;
  saving: boolean;
};

export function DeckStudio({
  conversationId,
  deckId,
  lessonTitle,
  deck: loaded,
  returnTo,
  periodMinutes,
  pictures,
  pictureUploads,
  activeTime,
  chat,
  error,
  saving,
}: DeckStudioProps) {
  // "Planned in" is working time (Nov 3): editing the deck is planning too.
  useActiveTime({ conversationId, enabled: activeTime });
  const [deck, setDeck] = useState<SlideDeck>(loaded);
  // The newest deck, for two edits in one keystroke (the words, then Enter).
  const latest = useRef(deck);
  const [selected, setSelected] = useState(0);
  const [addedPictures, setAddedPictures] = useState<DeckPictures>({});
  const [more, setMore] = useState(false);
  const [undo, setUndo] = useState<{ slide: Slide; index: number; title: string } | null>(null);
  // One history for everything done here (Kevin, Dec 6). The ref is the truth; the state draws the buttons.
  const history = useRef<DeckHistory>(emptyDeckHistory());
  const [, setHistoryShown] = useState<DeckHistory>(history.current);
  // Drawn again from the deck after an edit that was not typed on the slide itself.
  const [revision, setRevision] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const saving_ = useRef(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The box to put the caret in once the slide is drawn again.
  const [focus, setFocus] = useState<{ source: KitV4Source; select: 'all' | 'end' } | null>(null);
  const [pointing, setPointing] = useState<DeckPointing | null>(null);
  // On a timeline or a map: the event or place in focus, as in Present. Undefined: the overview.
  const [step, setStep] = useState<number | undefined>(undefined);
  const [picture, setPicture] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const stage = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );

  const at = Math.min(selected, deck.slides.length - 1);
  const slide = deck.slides[at]!;

  function put(next: SlideDeck, step: StepOptions = {}) {
    const previous = latest.current;
    if (next === previous) return;
    if (step) {
      history.current = recordDeckStep(history.current, previous, { ...step, now: Date.now() });
      setHistoryShown(history.current);
    }
    latest.current = next;
    setDeck(next);
    // Typing on the slide is already on it; anything else is drawn again.
    if (!step?.group?.startsWith('slide:')) setRevision((value) => value + 1);
  }
  const change = (edit: (deck: SlideDeck) => SlideDeck, step: StepOptions = {}) => put(edit(latest.current), step);

  function walk(direction: 'undo' | 'redo') {
    const moved = (direction === 'undo' ? undoDeckStep : redoDeckStep)(history.current, latest.current);
    if (!moved) return;
    history.current = moved.history;
    setHistoryShown(moved.history);
    latest.current = moved.deck;
    setDeck(moved.deck);
    setRevision((value) => value + 1);
    setSelected((was) => Math.min(was, moved.deck.slides.length - 1));
    setPointing(null);
    setUndo(null);
  }

  function select(index: number) {
    setSelected(index);
    setPointing(null);
    setStep(undefined);
  }

  /** A map slide's places, found again after a name changed (Nov 19): the pin moves, or comes off the map. */
  async function findPlaces(index: number) {
    const asked = latest.current.slides[index];
    if (!asked || asked.layout !== 'map') return;
    const { focus: _focus, ...slide } = asked;
    try {
      const response = await fetch('/api/domain/lesson-planner/places', { method: 'POST', body: new URLSearchParams({ slide: JSON.stringify(slide) }) });
      const body = (await response.json().catch(() => ({}))) as { places?: NonNullable<Slide['places']>; view?: Slide['view'] | null };
      if (!response.ok || !body.places) return;
      change((current) => {
        const now = current.slides[index];
        // Only if the names are still the ones that were asked about.
        if (!now || now.layout !== 'map' || JSON.stringify(now.places?.map((place) => [place.name, place.where])) !== JSON.stringify(body.places!.map((place) => [place.name, place.where]))) return current;
        // What the teacher typed since stays; the positions are Yawp!'s.
        const places = now.places!.map((place, i) => {
          const { lat: _lat, lon: _lon, found: _found, ...typed } = place;
          const { lat, lon, found } = body.places![i]!;
          return lat === undefined || lon === undefined ? typed : { ...typed, lat, lon, ...(found ? { found } : {}) };
        });
        return { ...current, slides: current.slides.map((old, i) => (i === index ? { ...old, places, view: body.view ?? undefined } : old)) };
      }, null);
    } catch {
      // The pin stays where it was; saving finds the places again.
    }
  }

  function remove(index: number) {
    const current = latest.current;
    if (current.slides.length <= 1) return;
    setUndo({ slide: current.slides[index]!, index, title: current.slides[index]!.title });
    put(deleteSlide(current, index), { label: 'Delete slide' });
    setSelected((was) => Math.max(0, Math.min(was, current.slides.length - 2)));
    setPointing(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), UNDO_MS);
  }

  useEffect(() => {
    if (!focus) return;
    const box = stage.current?.querySelector<HTMLElement>(`[data-source="${sourceKey(focus.source)}"]`);
    if (box) {
      // A box the caret was already in keeps what was typed there; after a
      // line is removed it stands for the next line, so it takes that line's words.
      const words = sourceText(latest.current, Math.min(selected, latest.current.slides.length - 1), focus.source);
      if (words !== undefined && box.textContent !== words) box.textContent = words;
      box.focus();
      const range = document.createRange();
      range.selectNodeContents(box);
      if (focus.select === 'end') range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    setFocus(null);
    // Only a new place for the caret runs this, never the deck changing under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const edit = useMemo<KitV4SlideEdit>(
    () => ({
      onText: (source, text) => change((current) => applySlideText(current, at, source, text), { group: `slide:${at}:${sourceKey(source)}` }),
      onEnter: (source) => {
        const added = insertSlideListItem(latest.current, at, source);
        if (!added) return;
        put(added.deck, { label: 'New line', group: `slide:${at}:list` });
        if (added.focus) setFocus({ source: added.focus, select: 'all' });
      },
      onRemove: (source) => {
        const removed = removeSlideListItem(latest.current, at, source);
        if (!removed) return;
        put(removed.deck, { label: 'Remove line', group: `slide:${at}:list` });
        if (removed.focus) setFocus({ source: removed.focus, select: 'end' });
      },
      onFocus: (source: KitV4Source | null) => {
        // Leaving a box keeps what was pointed at: the next click is often the chat.
        if (!source || !chat || source.on !== 'slide') return;
        setPointing({
          slide: at + 1,
          field: source.field,
          index: source.index,
          key: source.key,
          label: `Slide ${at + 1}, ${sourceLabel(source).replace(/^Slide /, '').toLowerCase()}`,
          text: sourceText(latest.current, at, source) ?? '',
        });
      },
      onLeave: (source) => {
        if (source.field === 'places' && source.key === 'name') void findPlaces(at);
      },
      onPicture: pictureUploads ? () => fileInput.current?.click() : undefined,
    }),
    // `change` and `put` only touch refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [at, chat, pictureUploads]
  );

  function withPicture(added: DeckPicture) {
    setAddedPictures((current) => ({ ...current, [added.id]: added }));
    change(
      (current) => ({
        ...current,
        slides: current.slides.map((entry, index) => (index === at ? withSlidePicture(entry, added.id) : entry)),
      }),
      { label: 'Picture' }
    );
  }

  async function swapPicture(file: File) {
    setPicture({ busy: true, error: null });
    try {
      withPicture(await uploadSlidePicture(conversationId, file));
      setPicture({ busy: false, error: null });
    } catch (problem) {
      setPicture({ busy: false, error: (problem as Error).message });
    }
  }

  const steps = slideSteps(slide);
  const patch = (fields: Partial<Slide>, group = `fields:${at}`) => change((current) => updateSlide(current, at, fields), { group });

  // Leaving with unsaved changes asks first (Kevin, Dec 6); saving does not.
  const dirty = useMemo(() => JSON.stringify(deck) !== JSON.stringify(loaded), [deck, loaded]);
  const dirtyNow = useRef(dirty);
  dirtyNow.current = dirty;
  useEffect(() => {
    // A save that came back with a reason is not leaving.
    if (!saving) saving_.current = false;
  }, [saving, error]);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !saving_.current && currentLocation.pathname + currentLocation.search !== nextLocation.pathname + nextLocation.search
  );
  useBeforeUnload(
    useCallback((event: BeforeUnloadEvent) => {
      if (!dirtyNow.current || saving_.current) return;
      event.preventDefault();
      event.returnValue = '';
    }, [])
  );

  // The studio's keys, when nothing is being typed in: Undo, Redo, and the arrows between slides.
  const keys = useRef({ walk, select, at, count: deck.slides.length, chatOpen });
  keys.current = { walk, select, at, count: deck.slides.length, chatOpen };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const now = keys.current;
      if (event.key === 'Escape' && now.chatOpen && !(event.target instanceof HTMLElement && event.target.closest('[role="alertdialog"]'))) {
        setChatOpen(false);
        return;
      }
      if (event.defaultPrevented || isTyping(event.target)) return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.altKey && (event.key === 'z' || event.key === 'Z')) {
        event.preventDefault();
        now.walk(event.shiftKey ? 'redo' : 'undo');
      } else if (mod && !event.altKey && event.key === 'y') {
        event.preventDefault();
        now.walk('redo');
      } else if (!mod && !event.altKey && !event.shiftKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        event.preventDefault();
        now.select(Math.max(0, Math.min(now.at + (event.key === 'ArrowRight' ? 1 : -1), now.count - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <DeckPicturesProvider pictures={{ ...pictures, ...addedPictures }}>
      <section data-testid="deck-studio" className="h-full w-full overflow-y-auto">
        <link rel="stylesheet" href={GALLERY_FONTS_HREF} />
        <Form
          method="post"
          className="mx-auto w-full max-w-[96rem] px-4 py-6"
          onSubmit={() => {
            saving_.current = true;
          }}
        >
          <input type="hidden" name="deck" value={JSON.stringify(deck)} />
          <div className="mb-5 flex flex-wrap items-center gap-2 sm:gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link to={returnTo} aria-label="Back without saving">
                <ChevronLeft size={16} className="mr-1" />
                <span className="sm:hidden">Back</span>
                <span className="hidden sm:inline">Back without saving</span>
              </Link>
            </Button>
            {/* On a phone the title takes its own line under the buttons. */}
            <label className="order-last flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-1">
              <span className="sr-only shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:not-sr-only">Deck title</span>
              <input
                value={deck.title}
                maxLength={90}
                onChange={(event) => change((current) => ({ ...current, title: event.target.value }), { group: 'title' })}
                className="min-w-0 max-w-xl flex-1 rounded-lg border bg-background px-3 py-1.5 text-sm font-medium"
              />
            </label>
            <p className="hidden text-sm text-muted-foreground 2xl:block">{lessonTitle}</p>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 w-8 p-0"
                data-testid="deck-studio-undo"
                aria-label={history.current.past.length ? `Undo: ${history.current.past.at(-1)!.label.toLowerCase()}` : 'Undo'}
                title="Undo (Ctrl/⌘+Z)"
                disabled={!history.current.past.length}
                onClick={() => walk('undo')}
              >
                <Undo2 size={16} aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 w-8 p-0"
                data-testid="deck-studio-redo"
                aria-label="Redo"
                title="Redo (Ctrl/⌘+Shift+Z)"
                disabled={!history.current.future.length}
                onClick={() => walk('redo')}
              >
                <Redo2 size={16} aria-hidden />
              </Button>
              <Button type="button" size="sm" variant="outline" data-testid="deck-studio-preview" aria-label="Preview" onClick={() => setPreview(true)}>
                <Play size={14} aria-hidden />
                <span className="hidden sm:inline">Preview</span>
              </Button>
              {chat ? (
                <Button
                  type="button"
                  size="sm"
                  variant={pointing ? 'default' : 'outline'}
                  data-testid="deck-chat-toggle"
                  aria-expanded={chatOpen}
                  aria-label={pointing ? 'Ask Yawp! about this part' : 'Ask Yawp!'}
                  className="min-[1400px]:hidden"
                  onClick={() => setChatOpen((open) => !open)}
                >
                  <Sparkles size={14} aria-hidden />
                  <span className="hidden sm:inline">{pointing ? 'Ask about this part' : 'Ask Yawp!'}</span>
                </Button>
              ) : null}
              <Button type="submit" size="sm" data-testid="deck-editor-save" disabled={saving}>
                <Save size={15} className="mr-1.5" />
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">Save deck</span>
              </Button>
            </div>
          </div>
          {error ? (
            <p role="alert" className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              This deck can’t be saved yet: {error}
            </p>
          ) : null}

          <div
            className={
              chat
                ? // The slide always has the room: the chat sits beside it only on a wide screen.
                  'grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] min-[1400px]:grid-cols-[23rem_minmax(0,1fr)_17rem]'
                : 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]'
            }
          >
            {chat ? (
              <div
                data-testid="deck-chat-panel"
                className={cn(
                  chatOpen ? 'fixed inset-y-0 right-0 z-40 flex w-full max-w-[26rem] flex-col gap-2 border-l bg-background p-3 shadow-2xl' : 'hidden',
                  'min-[1400px]:static min-[1400px]:z-auto min-[1400px]:flex min-[1400px]:w-auto min-[1400px]:max-w-none min-[1400px]:border-0 min-[1400px]:bg-transparent min-[1400px]:p-0 min-[1400px]:shadow-none'
                )}
              >
                <div className="flex justify-end min-[1400px]:hidden">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setChatOpen(false)}>
                    <X size={14} aria-hidden />
                    Close
                  </Button>
                </div>
              <DeckChat
                conversationId={conversationId}
                deckId={deckId}
                deck={deck}
                periodMinutes={periodMinutes}
                pointing={pointing}
                onStopPointing={() => setPointing(null)}
                onShowSlide={(number) => select(Math.max(0, Math.min(number - 1, latest.current.slides.length - 1)))}
                onApply={(next) => {
                  // Yawp!'s deck comes back without the look it is drawn in.
                  put({ ...next, kit: latest.current.kit }, { label: 'Yawp!’s change' });
                  setSelected((was) => Math.min(was, next.slides.length - 1));
                }}
                onRestore={(before) => {
                  put({ ...before, kit: latest.current.kit }, { label: 'Undo Yawp!’s change' });
                  setSelected((was) => Math.min(was, before.slides.length - 1));
                }}
              />
              </div>
            ) : null}

            <div className="flex min-w-0 flex-col gap-4">
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <strong data-testid="deck-studio-position" className="font-semibold">
                  Slide {at + 1} of {deck.slides.length}
                </strong>
                <span className="text-muted-foreground">
                  Click any words on the slide to change them.{pictureUploads && slide.image ? ' Click the picture to swap it.' : ''}
                </span>
                {picture.busy ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 size={13} className="animate-spin" aria-hidden />
                    Adding the picture…
                  </span>
                ) : null}
              </p>
              {steps ? (
                // A timeline or a map: what Present steps through with the arrows, and what to check.
                <div data-testid="deck-studio-steps" className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                  <Button type="button" variant={step === undefined ? 'default' : 'outline'} size="sm" onClick={() => setStep(undefined)}>
                    All of it
                  </Button>
                  {Array.from({ length: steps }, (_, i) => (
                    <Button key={i} type="button" variant={step === i ? 'default' : 'outline'} size="sm" aria-label={`${slide.layout === 'map' ? 'Place' : 'Event'} ${i + 1}`} onClick={() => setStep(i)}>
                      {i + 1}
                    </Button>
                  ))}
                  <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                    {slide.layout === 'map' ? mapNote(slide) : 'In Present the arrows show these one at a time. Yawp! wrote the dates from memory: check them before class.'}
                  </span>
                </div>
              ) : null}
              {picture.error ? (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {picture.error}
                </p>
              ) : null}

              <div ref={stage} data-testid="deck-studio-slide" className="aspect-[16/9] w-full overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5">
                <GallerySlideCanvas key={`${at}:${revision}`} deck={withSlideFocus(deck, at, step)} index={at} edit={edit} />
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                data-testid="slide-picture-swap-input"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void swapPicture(file);
                }}
              />

              {/* What has no place on the slide: the teacher's notes and the minutes. */}
              <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_6.5rem]">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Notes for you <span className="font-normal normal-case tracking-normal">(students do not see these)</span>
                  </span>
                  <textarea
                    aria-label="Notes for you"
                    value={slide.speakerNotes}
                    rows={3}
                    onChange={(event) => patch({ speakerNotes: event.target.value }, `notes:${at}`)}
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Minutes</span>
                  <input
                    type="number"
                    aria-label="Minutes"
                    min={0}
                    max={60}
                    value={slide.minutes ?? ''}
                    onChange={(event) => patch({ minutes: event.target.value === '' ? undefined : Number(event.target.value) }, `minutes:${at}`)}
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                  />
                </label>
              </div>

              <details
                data-testid="deck-studio-more"
                open={more}
                onToggle={(event) => setMore((event.currentTarget as HTMLDetailsElement).open)}
                className="rounded-xl border bg-card"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                  More options
                  <span className="ml-2 font-normal text-muted-foreground">the slide’s layout, its picture, and anything not on the slide yet</span>
                </summary>
                {more ? (
                  <div className="px-1 pb-1">
                    <SlideFields
                      slide={slide}
                      gallery
                      edit={(fields) => patch(fields)}
                      conversationId={conversationId}
                      pictureUploads={pictureUploads}
                      onPicture={withPicture}
                      onRemovePicture={() =>
                        change(
                          (current) => ({
                            ...current,
                            slides: current.slides.map((entry, index) => (index === at ? withoutSlidePicture(entry) : entry)),
                          }),
                          { label: 'Remove picture' }
                        )
                      }
                      omit={['minutes', 'notes']}
                    />
                  </div>
                ) : null}
              </details>
            </div>

            <SlideRail
              deck={deck}
              at={at}
              periodMinutes={periodMinutes}
              gallery
              setDeck={(next) => put(next, { label: 'Move or copy a slide' })}
              setSelected={select}
              remove={remove}
            />
          </div>
        </Form>

        {undo ? (
          <DeletedSlideToast
            title={undo.title}
            onUndo={() => {
              // Back where it was, into the deck as it is now: what was typed since stays.
              put(restoreSlide(latest.current, undo.index, undo.slide), { label: 'Put back a slide' });
              setSelected(Math.min(undo.index, latest.current.slides.length - 1));
              setUndo(null);
            }}
          />
        ) : null}
        {preview ? (
          <DeckPreview
            deck={deck}
            start={at}
            onClose={(index) => {
              setPreview(false);
              select(index);
            }}
          />
        ) : null}
        <UnsavedChangesDialog
          open={blocker.state === 'blocked'}
          onContinueEditing={() => blocker.reset?.()}
          onDiscard={() => blocker.proceed?.()}
        />
      </section>
    </DeckPicturesProvider>
  );
}
