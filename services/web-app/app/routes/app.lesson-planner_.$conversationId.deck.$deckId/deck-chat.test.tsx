import { GlobalRegistrator } from '@happy-dom/global-registrator';

// Registered here only if no other file did, and taken down after: happy-dom's
// Response would otherwise reach the server tests that run later in the process.
let registeredHere = false;
try {
  GlobalRegistrator.register();
  registeredHere = true;
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SlideDeck } from '~/domain/lesson-planner/slide-deck';

const { DeckChat } = await import('./deck-chat');

afterAll(async () => {
  if (registeredHere) await GlobalRegistrator.unregister();
});

const DECK: SlideDeck = {
  title: 'Fahrenheit 451, Part 2',
  slides: [
    { layout: 'title', title: 'Fahrenheit 451', speakerNotes: 'Open.', minutes: 5 },
    { layout: 'discuss', title: 'Why burn books?', question: 'What is lost when a book burns?', speakerNotes: 'Listen.', minutes: 20 },
    { layout: 'bullets', title: 'Words to know', bullets: ['Censorship'], speakerNotes: 'Quick.', minutes: 25 },
  ],
};

type Reply = { status?: number; body: Record<string, unknown> } | 'hang';
let replies: Reply[] = [];
let sent: Record<string, string>[] = [];
const realFetch = globalThis.fetch;

beforeEach(() => {
  localStorage.clear();
  replies = [];
  sent = [];
  globalThis.fetch = mock(async (_url: unknown, init?: { body?: URLSearchParams }) => {
    sent.push(Object.fromEntries(new URLSearchParams(init?.body?.toString() ?? '')));
    const reply = replies.shift() ?? { body: { reply: 'ok', applied: false, changes: [] } };
    if (reply === 'hang') return new Promise<Response>(() => {});
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
});

let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  document.body.innerHTML = '';
  root = null;
  globalThis.fetch = realFetch;
});

type Props = Parameters<typeof DeckChat>[0];
let current: Props | null = null;

function render(props: Partial<Props> = {}) {
  const onApply = mock((_deck: SlideDeck) => {});
  const onRestore = mock((_deck: SlideDeck) => {});
  const onShowSlide = mock((_slide: number) => {});
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  current = {
    conversationId: 'c1',
    deckId: 'd1',
    deck: DECK,
    periodMinutes: 40,
    pointing: null,
    onStopPointing: () => {},
    onApply,
    onRestore,
    onShowSlide,
    ...props,
  };
  act(() => root!.render(<DeckChat {...current!} />));
  return { container, onApply, onRestore, onShowSlide };
}

/** The studio drawing the panel again, with the deck as it is now. */
function rerender(props: Partial<Props>) {
  current = { ...current!, ...props };
  act(() => root!.render(<DeckChat {...current!} />));
}

const withTitle = (deck: SlideDeck, index: number, title: string): SlideDeck => ({
  ...deck,
  slides: deck.slides.map((slide, i) => (i === index ? { ...slide, title } : slide)),
});

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const allById = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
const button = (name: string) =>
  [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name) as HTMLButtonElement | undefined;
const settle = () => act(async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
});

async function say(text: string) {
  const box = document.querySelector('textarea')!;
  // The test preload loads react-dom before happy-dom is registered, so React
  // never listens for "input" here. Typing is the box's own change handler.
  const props = (box as unknown as Record<string, { onChange: (event: unknown) => void }>)[
    Object.keys(box).find((key) => key.startsWith('__reactProps$'))!
  ]!;
  act(() => {
    box.value = text;
    props.onChange({ target: box, currentTarget: box });
  });
  const send = button('Send')!;
  if (send.disabled) throw new Error(`Send is off after typing; the box reads "${box.value}"`);
  act(() => send.click());
  await settle();
}

describe('DeckChat: Ask Yawp!, revamped (Kevin, Dec 6)', () => {
  test('starters fit the deck: a deck over the period is offered a trim to fit', () => {
    render();
    const starters = allById('deck-chat-starter').map((chip) => chip.textContent);
    expect(starters).toContain('Fit it to 40 minutes');
    expect(starters).toContain('Fewer words on every slide');
    act(() => root!.unmount());
    root = null;
    render({ periodMinutes: 60 });
    expect(allById('deck-chat-starter').map((chip) => chip.textContent)).not.toContain('Fit it to 60 minutes');
  });

  test('the composer is labeled, says how to send, and keeps Send off until there are words', () => {
    render();
    expect(document.querySelector('label')!.textContent).toBe('Ask about the whole deck');
    expect(byId('deck-chat-hint')!.textContent).toContain('Enter to send');
    expect(button('Send')!.disabled).toBe(true);
  });

  test('the teacher’s line shows at once, with Yawp! working under it', async () => {
    replies = ['hang'];
    render();
    await say('make it more thematic');
    expect(byId('deck-chat')!.textContent).toContain('make it more thematic');
    expect(byId('deck-chat-working')).not.toBeNull();
    expect(document.querySelector('textarea')!.value).toBe('');
  });

  test('a question back comes with choices to tap; a tap answers it, with the conversation sent along', async () => {
    replies = [
      { body: { reply: 'Themes before the history, or woven into the slides?', applied: false, changes: [], choices: ['Themes first', 'Woven in'] } },
      { body: { reply: 'Wove a theme into each slide.', applied: true, deck: DECK, changes: [{ slide: 2, kind: 'changed', title: 'Why burn books?' }] } },
    ];
    render();
    await say('make the deck more of a thematic introduction');
    expect(sent[0]!.history).toBe('[]');
    const chips = allById('deck-chat-choice');
    expect(chips.map((chip) => chip.textContent)).toEqual(['Themes first', 'Woven in', 'You decide']);
    act(() => chips[1]!.click());
    await settle();
    expect(sent[1]!.line).toBe('Woven in');
    expect(JSON.parse(sent[1]!.history!)).toEqual([
      { from: 'teacher', text: 'make the deck more of a thematic introduction' },
      { from: 'yawp', text: 'Themes before the history, or woven into the slides?' },
    ]);
    // Answered: the chips go.
    expect(allById('deck-chat-choice')).toHaveLength(0);
  });

  test('what changed is told to the model next time, and each change jumps to its slide', async () => {
    replies = [
      { body: { reply: 'Trimmed it.', applied: true, deck: DECK, changes: [{ slide: 2, kind: 'changed', title: 'Why burn books?' }] } },
    ];
    const { onApply, onShowSlide } = render();
    await say('fewer words');
    expect(onApply).toHaveBeenCalledTimes(1);
    const row = allById('deck-chat-change')[0]!;
    expect(row.textContent).toContain('Why burn books?');
    act(() => row.click());
    expect(onShowSlide).toHaveBeenCalledWith(2);
    await say('now the next one');
    expect(JSON.parse(sent[1]!.history!)[1]).toEqual({ from: 'yawp', text: 'Trimmed it. (Changed: slide 2 “Why burn books?”)' });
  });

  test('a failure keeps the line and offers Try again, which sends it again', async () => {
    replies = [{ status: 503, body: { error: 'Yawp! could not make that change just now. Try again.' } }];
    render();
    await say('add a quiz');
    expect(byId('deck-chat-error')!.textContent).toContain('could not make that change');
    act(() => button('Try again')!.click());
    await settle();
    expect(sent.map((body) => body.line)).toEqual(['add a quiz', 'add a quiz']);
    expect(byId('deck-chat-error')).toBeNull();
    expect(byId('deck-chat')!.textContent!.match(/add a quiz/g)).toHaveLength(1);
  });
});

describe('DeckChat: Undo keeps what the teacher typed since (Kevin, Dec 6)', () => {
  const AFTER = withTitle(DECK, 0, 'Fahrenheit 451: memory and fire');

  async function changeTitleSlide() {
    replies = [{ body: { reply: 'Retitled the opener.', applied: true, deck: AFTER, changes: [{ slide: 1, kind: 'changed', title: 'Fahrenheit 451: memory and fire' }] } }];
    const rendered = render();
    await say('a more thematic title');
    return rendered;
  }

  test('a hand edit on another slide since stays when Yawp!’s change is undone', async () => {
    const { onRestore } = await changeTitleSlide();
    rerender({ deck: withTitle(AFTER, 2, 'MY OWN EDIT') });
    act(() => button('Undo these changes')!.click());
    const restored = onRestore.mock.calls[0]![0];
    expect(restored.slides.map((slide) => slide.title)).toEqual(['Fahrenheit 451', 'Why burn books?', 'MY OWN EDIT']);
    expect(byId('deck-chat')!.textContent).toContain('Put back as it was.');
  });

  test('a hand edit on the same slide asks first; Keep leaves the deck alone', async () => {
    const { onRestore } = await changeTitleSlide();
    rerender({ deck: withTitle(AFTER, 0, 'Retyped by me') });
    act(() => button('Undo these changes')!.click());
    expect(onRestore).not.toHaveBeenCalled();
    expect(byId('deck-chat-undo-conflict')!.textContent).toContain('You’ve changed');
    act(() => button('Keep my edits')!.click());
    expect(byId('deck-chat-undo-conflict')).toBeNull();
    expect(onRestore).not.toHaveBeenCalled();
    act(() => button('Undo these changes')!.click());
    act(() => button('Undo anyway')!.click());
    expect(onRestore.mock.calls[0]![0].slides[0]!.title).toBe('Fahrenheit 451');
  });
});

describe('DeckChat: the conversation survives a reload (Kevin, Dec 6)', () => {
  test('the lines come back for the same deck, marked as earlier, without an Undo that no longer fits', async () => {
    replies = [{ body: { reply: 'Trimmed it.', applied: true, deck: DECK, changes: [{ slide: 2, kind: 'changed', title: 'Why burn books?' }] } }];
    render();
    await say('fewer words');
    act(() => root!.unmount());
    root = null;
    render();
    await settle();
    const chat = byId('deck-chat')!;
    expect(chat.textContent).toContain('fewer words');
    expect(chat.textContent).toContain('Trimmed it.');
    expect(byId('deck-chat-earlier')).not.toBeNull();
    expect(button('Undo these changes')).toBeUndefined();
    // What it sends next carries the conversation from before the reload.
    await say('and the next one');
    expect(JSON.parse(sent[1]!.history!).map((turn: { from: string }) => turn.from)).toEqual(['teacher', 'yawp']);
  });

  test('another deck has its own conversation, and Start over forgets this one', async () => {
    render();
    await say('fewer words');
    act(() => root!.unmount());
    root = null;
    render({ deckId: 'd2' });
    await settle();
    expect(byId('deck-chat')!.textContent).not.toContain('fewer words');
    act(() => root!.unmount());
    root = null;
    render();
    await settle();
    act(() => button('Start over')!.click());
    act(() => root!.unmount());
    root = null;
    render();
    await settle();
    expect(byId('deck-chat')!.textContent).not.toContain('fewer words');
  });
});
