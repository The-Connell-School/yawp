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

afterAll(async () => {
  if (registeredHere) await GlobalRegistrator.unregister();
});
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DeckPickerStep } from '~/domain/lesson-planner/deck-pieces';
// Loaded after happy-dom is registered: Radix decides at import time whether
// there is a document to portal the dialog into.
const { DeckPiecesDialog } = await import('./deck-pieces-dialog');
const { PlanQuickReference } = await import('./plan-quick-reference');
const { StepMakeActions } = await import('./step-make-actions');

let root: Root | null = null;

function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(element));
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  document.body.innerHTML = '';
  root = null;
});

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const allById = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
const click = (element: Element | null | undefined) => {
  if (!element) throw new Error('missing element');
  act(() => {
    (element as HTMLElement).click();
  });
};

describe('PlanQuickReference (Kevin, Dec 6)', () => {
  const steps = [
    { key: 'st', title: 'Class starter', minutes: 8, inLesson: true },
    { key: 'st:1', title: 'Context: Bradbury, 1953', minutes: 10, inLesson: false },
    { key: 'st:2', title: 'Read aloud: pp. 1–10', minutes: null, inLesson: false },
  ];

  test('a closed drop-down that counts the steps and the minutes', () => {
    render(<PlanQuickReference steps={steps} onJump={() => {}} />);
    const details = byId('plan-quick-reference') as HTMLDetailsElement;
    expect(details.tagName).toBe('DETAILS');
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe('Quick reference · 3 steps · 18 min');
  });

  test('each row jumps to its step and says whether it is in the lesson', () => {
    const onJump = mock((_key: string) => {});
    render(<PlanQuickReference steps={steps} onJump={onJump} />);
    const rows = allById('quick-ref-step');
    expect(rows.map((row) => row.textContent)).toEqual([
      '1Class starter8 minIn your lesson',
      '2Context: Bradbury, 195310 min',
      '3Read aloud: pp. 1–10',
    ]);
    click(rows[1]);
    expect(onJump).toHaveBeenCalledWith('st:1');
  });
});

describe('StepMakeActions (Kevin, Dec 6)', () => {
  test('a handout in one tap; slides ask for this part or the whole lesson', () => {
    const onHandout = mock(() => {});
    const onThisPart = mock(() => {});
    const onWhole = mock(() => {});
    render(
      <StepMakeActions title="Context" onHandout={onHandout} onSlidesThisPart={onThisPart} onSlidesWholeLesson={onWhole} />
    );
    click(byId('step-make-handout'));
    expect(onHandout).toHaveBeenCalledTimes(1);
    expect(byId('step-slides-scope')).toBeNull();
    click(byId('step-make-slides'));
    expect(byId('step-slides-scope')!.textContent).toContain('Slides for just this part, or the whole lesson?');
    click(byId('step-slides-whole-lesson'));
    expect(onWhole).toHaveBeenCalledTimes(1);
    expect(byId('step-slides-scope')).toBeNull();
    click(byId('step-make-slides'));
    click(byId('step-slides-this-part'));
    expect(onThisPart).toHaveBeenCalledTimes(1);
  });
});

describe('DeckPiecesDialog (Kevin, Dec 6)', () => {
  const steps: DeckPickerStep[] = [
    {
      key: 'st',
      title: 'Class starter',
      minutes: 5,
      segmentKeys: ['st'],
      isIn: false,
      options: [
        { key: 'dp', label: 'Think of a conversation where the real issue was never named.' },
        { key: 'dp:1', label: 'What do people avoid saying out loud?' },
      ],
      chosenOption: null,
    },
    { key: 'st:1', title: 'Mini-lesson: the iceberg', minutes: 15, segmentKeys: ['st:1'], isIn: false, options: null, chosenOption: null },
  ];

  test('every part starts checked, and a missing choice holds the build', () => {
    const onBuild = mock((_keys: string[]) => {});
    render(<DeckPiecesDialog open steps={steps} onOpenChange={() => {}} onBuild={onBuild} />);
    const dialog = byId('deck-pieces-dialog')!;
    expect(dialog.textContent).toContain('Class starter');
    expect(dialog.textContent).toContain('Mini-lesson: the iceberg');
    expect(dialog.textContent).toContain('Pick one class starter');
    expect((byId('deck-pieces-build') as HTMLButtonElement).disabled).toBe(true);
    click(allById('deck-pieces-option')[1]!.querySelector('input'));
    expect((byId('deck-pieces-build') as HTMLButtonElement).disabled).toBe(false);
    click(byId('deck-pieces-build'));
    expect(onBuild).toHaveBeenCalledWith(['dp:1', 'st:1']);
  });

  test('unchecking a part leaves it out; what is already in shows as in', () => {
    const onBuild = mock((_keys: string[]) => {});
    const settled: DeckPickerStep[] = [{ ...steps[0]!, chosenOption: 'dp' }, { ...steps[1]!, key: 'st:2', title: 'Pair talk', segmentKeys: ['st:2'] }, steps[1]!];
    render(<DeckPiecesDialog open steps={settled} onOpenChange={() => {}} onBuild={onBuild} />);
    const step = (title: string) => allById('deck-pieces-step').find((row) => row.textContent?.includes(title))!;
    expect(step('Class starter').textContent).toContain('In your lesson');
    // Only what is in starts checked; the teacher adds the rest.
    click(step('Pair talk').querySelector('input[type="checkbox"]'));
    click(byId('deck-pieces-build'));
    expect(onBuild).toHaveBeenCalledWith(['st:2']);
  });
});
