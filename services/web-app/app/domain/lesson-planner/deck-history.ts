/**
 * Undo in the deck studio (Kevin, Dec 6).
 *
 * The studio keeps one history of the deck: typing (one step per box, until a
 * pause), slides moved, copied, deleted, and Yawp!'s changes. Undo and Redo
 * walk it, from the header or with Ctrl/Cmd+Z.
 *
 * Yawp!'s own "Undo these changes" is finer than that: it takes back only the
 * slides Yawp! changed, so whatever the teacher typed since stays. When the
 * teacher changed one of those same slides since, or added or removed slides,
 * there is no clean way to tell the two apart, and the page asks first.
 */
import type { Slide, SlideDeck } from './slide-deck';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The deck without the look it is drawn in, which is the page's, not an edit. */
function content({ kit: _kit, ...rest }: SlideDeck) {
  return rest;
}

export type UndoDeckChange = { ok: true; deck: SlideDeck } | { ok: false };

/**
 * Yawp!'s change (`before` → `after`) taken back from the deck as it is now.
 * Every slide Yawp! left alone keeps what the teacher has typed on it since;
 * every slide Yawp! wrote is put back as it was. The deck comes back in the
 * order it had before the change.
 */
export function undoDeckChange({ before, after, current }: { before: SlideDeck; after: SlideDeck; current: SlideDeck }): UndoDeckChange {
  const keepKit = (deck: SlideDeck): SlideDeck => {
    const { kit: _kit, ...rest } = deck;
    return current.kit ? { ...rest, kit: current.kit } : rest;
  };
  if (same(content(current), content(after))) return { ok: true, deck: keepKit(before) };
  // Slides added or removed by hand since: which is which cannot be told.
  if (current.slides.length !== after.slides.length) return { ok: false };

  // Where each slide from before is now, if Yawp! left it alone.
  const used = new Set<number>();
  const at = before.slides.map((slide) => {
    const found = after.slides.findIndex((candidate, index) => !used.has(index) && same(candidate, slide));
    if (found >= 0) used.add(found);
    return found;
  });
  // A slide Yawp! wrote that the teacher has changed since: asking is the only safe answer.
  for (let index = 0; index < after.slides.length; index++) {
    if (!used.has(index) && !same(after.slides[index], current.slides[index])) return { ok: false };
  }
  const slides: Slide[] = before.slides.map((slide, index) => (at[index]! >= 0 ? current.slides[at[index]!]! : slide));

  // The deck's own words (its title, subtitle, unit), by the same rule.
  const fields = new Set([...Object.keys(before), ...Object.keys(after), ...Object.keys(current)].filter((key) => key !== 'slides' && key !== 'kit'));
  const deck: Record<string, unknown> = {};
  for (const field of fields) {
    const was = (before as Record<string, unknown>)[field];
    const yawp = (after as Record<string, unknown>)[field];
    const now = (current as Record<string, unknown>)[field];
    let value = now;
    if (!same(was, yawp)) {
      if (!same(now, yawp)) return { ok: false };
      value = was;
    }
    if (value !== undefined) deck[field] = value;
  }
  return { ok: true, deck: keepKit({ ...(deck as Omit<SlideDeck, 'slides'>), slides }) };
}

export type DeckStep = { deck: SlideDeck; label: string; group?: string; at: number };
export type DeckHistory = { past: DeckStep[]; future: DeckStep[] };

const MAX_STEPS = 50;
/** Typing in one box within this long of the last keystroke is the same step. */
const TYPING_PAUSE_MS = 1500;

export const emptyDeckHistory = (): DeckHistory => ({ past: [], future: [] });

/** The deck as it was before an edit, kept so the edit can be undone. */
export function recordDeckStep(
  history: DeckHistory,
  previous: SlideDeck,
  { label = 'Edit', group, now }: { label?: string; group?: string; now: number }
): DeckHistory {
  const last = history.past.at(-1);
  if (group && last?.group === group && now - last.at < TYPING_PAUSE_MS) {
    return { past: [...history.past.slice(0, -1), { ...last, at: now }], future: [] };
  }
  return { past: [...history.past, { deck: previous, label, group, at: now }].slice(-MAX_STEPS), future: [] };
}

export function undoDeckStep(history: DeckHistory, current: SlideDeck): { history: DeckHistory; deck: SlideDeck; label: string } | null {
  const last = history.past.at(-1);
  if (!last) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [...history.future, { deck: current, label: last.label, at: last.at }] },
    deck: last.deck,
    label: last.label,
  };
}

export function redoDeckStep(history: DeckHistory, current: SlideDeck): { history: DeckHistory; deck: SlideDeck; label: string } | null {
  const next = history.future.at(-1);
  if (!next) return null;
  return {
    history: { past: [...history.past, { deck: current, label: next.label, at: next.at }], future: history.future.slice(0, -1) },
    deck: next.deck,
    label: next.label,
  };
}

/** A deleted slide put back where it was, into the deck as it is now. */
export function restoreSlide(deck: SlideDeck, index: number, slide: Slide): SlideDeck {
  const at = Math.max(0, Math.min(index, deck.slides.length));
  return { ...deck, slides: [...deck.slides.slice(0, at), slide, ...deck.slides.slice(at)] };
}
