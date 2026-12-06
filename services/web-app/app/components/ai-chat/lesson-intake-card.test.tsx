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

import { afterAll, afterEach, describe, expect, mock, test } from 'bun:test';

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LessonAsk } from '~/domain/lesson-planner/lesson-ask';
import { LessonIntakeCard } from './lesson-intake-card';

afterAll(async () => {
  if (registeredHere) await GlobalRegistrator.unregister();
});

let root: Root | null = null;

function render(asks: LessonAsk[], onSend = mock((_message: string) => {})) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <LessonIntakeCard
        asks={asks}
        teacherClasses={[{ id: 'c5', title: 'English 11 - Period 5', periodMinutes: 50 }]}
        onSend={onSend}
      />
    )
  );
  return { container, onSend };
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  document.body.innerHTML = '';
  root = null;
});

const companionAsk: LessonAsk = {
  kind: 'companion',
  options: [
    '"We Wear the Mask" — Paul Laurence Dunbar, poem, 1896: identity and truth',
    '"London" — William Blake, poem, 1794: power and freedom',
  ],
};

const q = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

function click(element: Element | null) {
  if (!element) throw new Error('missing element');
  act(() => {
    (element as HTMLElement).click();
  });
}

describe('LessonIntakeCard: a companion text is a fork the teacher must take (Kevin, Dec 6)', () => {
  test('asks yes or no first, previews the texts, and hides the list until yes', () => {
    const { container } = render([companionAsk]);
    const step = q(container, 'intake-companion')!;
    expect(step.textContent).toContain('Do you want a companion text?');
    expect(step.textContent).not.toContain('Optional');
    expect(q(container, 'intake-companion-yes')!.textContent).toContain('We Wear the Mask');
    expect(q(container, 'intake-companion-yes')!.textContent).toContain('London');
    expect(q(container, 'intake-companion-no')).not.toBeNull();
    expect(q(container, 'intake-companion-options')).toBeNull();
  });

  test('Send waits for the decision', () => {
    const { container } = render([companionAsk]);
    expect((q(container, 'lesson-ask-send') as HTMLButtonElement).disabled).toBe(true);
    click(q(container, 'intake-companion-no')!.querySelector('input'));
    expect((q(container, 'lesson-ask-send') as HTMLButtonElement).disabled).toBe(false);
  });

  test('yes opens the list, and Send waits for a text or "You choose"', () => {
    const { container, onSend } = render([companionAsk]);
    click(q(container, 'intake-companion-yes')!.querySelector('input'));
    const options = q(container, 'intake-companion-options')!;
    expect(options.textContent).toContain('You choose');
    expect((q(container, 'lesson-ask-send') as HTMLButtonElement).disabled).toBe(true);
    click(options.querySelector('input'));
    click(q(container, 'lesson-ask-send'));
    expect(onSend.mock.calls[0]![0]).toContain('Pair it with "We Wear the Mask"');
  });

  test('Just build with the question unanswered asks for the decision instead of sending', () => {
    const goal: LessonAsk = { kind: 'goal', options: ['Make and defend a claim'] };
    const { container, onSend } = render([goal, companionAsk]);
    expect(q(container, 'intake-companion')).toBeNull();
    click(q(container, 'lesson-ask-just-build'));
    expect(onSend).not.toHaveBeenCalled();
    expect(q(container, 'intake-companion')).not.toBeNull();
    expect(q(container, 'intake-companion-needed')).not.toBeNull();
    click(q(container, 'intake-companion-no')!.querySelector('input'));
    click(q(container, 'lesson-ask-just-build'));
    expect(onSend.mock.calls[0]![0]).toContain('No companion text.');
  });
});
