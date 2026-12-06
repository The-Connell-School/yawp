import { describe, expect, test } from 'bun:test';
import type { SlideDeck } from './slide-deck';
import { emptyDeckHistory, recordDeckStep, redoDeckStep, restoreSlide, undoDeckChange, undoDeckStep } from './deck-history';

const deck = (titles: string[], extra: Partial<SlideDeck> = {}): SlideDeck => ({
  title: 'Fahrenheit 451',
  slides: titles.map((title) => ({ layout: 'bullets', title, bullets: ['x'], speakerNotes: 'n' })),
  ...extra,
});
const titles = (d: SlideDeck) => d.slides.map((slide) => slide.title);

describe('undoDeckChange: Yawp!’s change taken back, the teacher’s own edits kept (Kevin, Dec 6)', () => {
  const before = deck(['Open', 'Recap', 'Faber']);
  const after = deck(['Open (Yawp)', 'Recap', 'Faber']);

  test('nothing edited since: the deck as it was', () => {
    expect(undoDeckChange({ before, after, current: { ...after, kit: 'v4.1' } })).toEqual({ ok: true, deck: { ...before, kit: 'v4.1' } });
  });

  test('a hand edit on another slide since: kept, and only Yawp!’s slide goes back', () => {
    const current = deck(['Open (Yawp)', 'Recap', 'MY EDIT']);
    const undone = undoDeckChange({ before, after, current });
    expect(undone.ok && titles(undone.deck)).toEqual(['Open', 'Recap', 'MY EDIT']);
  });

  test('the deck title Yawp! changed goes back; one the teacher retyped is a conflict', () => {
    const renamed = { ...after, title: 'Yawp title' };
    expect(undoDeckChange({ before, after: renamed, current: renamed })).toEqual({ ok: true, deck: before });
    expect(undoDeckChange({ before, after: renamed, current: { ...renamed, title: 'Mine' } }).ok).toBe(false);
  });

  test('the teacher changed the same slide since, or added or removed slides: a conflict, never a silent loss', () => {
    expect(undoDeckChange({ before, after, current: deck(['Open (Yawp) + mine', 'Recap', 'Faber']) }).ok).toBe(false);
    expect(undoDeckChange({ before, after, current: deck(['Open (Yawp)', 'Recap', 'Faber', 'New']) }).ok).toBe(false);
  });

  test('a slide Yawp! added, with hand edits elsewhere since: the added slide comes out and the edits stay', () => {
    const added = deck(['Open', 'Big questions', 'Recap', 'Faber']);
    const current = deck(['Open', 'Big questions', 'Recap', 'MY EDIT']);
    const undone = undoDeckChange({ before, after: added, current });
    expect(undone.ok && titles(undone.deck)).toEqual(['Open', 'Recap', 'MY EDIT']);
  });
});

describe('the studio’s one undo history (Kevin, Dec 6)', () => {
  test('typing in one box is one step; a new box or a pause starts another', () => {
    let history = emptyDeckHistory();
    history = recordDeckStep(history, deck(['a']), { group: 'text:0:title', now: 0 });
    history = recordDeckStep(history, deck(['ab']), { group: 'text:0:title', now: 500 });
    history = recordDeckStep(history, deck(['abc']), { group: 'text:0:title', now: 900 });
    expect(history.past.map((step) => titles(step.deck))).toEqual([['a']]);
    history = recordDeckStep(history, deck(['abcd']), { group: 'notes:0', now: 1000 });
    history = recordDeckStep(history, deck(['abcd!']), { group: 'notes:0', now: 9000 });
    expect(history.past).toHaveLength(3);
  });

  test('undo and redo walk the steps, and a new step clears what could be redone', () => {
    let history = emptyDeckHistory();
    history = recordDeckStep(history, deck(['one']), { label: 'Delete slide', now: 0 });
    const undone = undoDeckStep(history, deck(['two']))!;
    expect(titles(undone.deck)).toEqual(['one']);
    expect(undone.label).toBe('Delete slide');
    const redone = redoDeckStep(undone.history, undone.deck)!;
    expect(titles(redone.deck)).toEqual(['two']);
    expect(undoDeckStep(emptyDeckHistory(), deck(['x']))).toBeNull();
    const fresh = recordDeckStep(undone.history, deck(['one']), { label: 'Move', now: 1 });
    expect(fresh.future).toHaveLength(0);
  });

  test('the history keeps the last fifty steps', () => {
    let history = emptyDeckHistory();
    for (let i = 0; i < 60; i++) history = recordDeckStep(history, deck([`s${i}`]), { label: 'x', now: i * 10_000 });
    expect(history.past).toHaveLength(50);
    expect(titles(history.past[0]!.deck)).toEqual(['s10']);
  });
});

describe('restoreSlide: a deleted slide comes back where it was, whatever was typed since', () => {
  test('put back at its place, or at the end when the deck is shorter now', () => {
    const slide = deck(['Gone']).slides[0]!;
    expect(titles(restoreSlide(deck(['a', 'b']), 1, slide))).toEqual(['a', 'Gone', 'b']);
    expect(titles(restoreSlide(deck(['a']), 5, slide))).toEqual(['a', 'Gone']);
  });
});
