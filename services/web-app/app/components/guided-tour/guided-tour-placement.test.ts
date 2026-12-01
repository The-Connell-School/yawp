import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Shared Bun test process.
}

import { describe, expect, mock, test } from 'bun:test';
import { tourForPage } from '~/domain/guided-tours/tours';

const { resolveSteps } = await import('./guided-tour');

describe('guided tour step resolution', () => {
  test('does not scroll every target while resolving document tour steps', () => {
    const scrollIntoView = mock((_options?: ScrollIntoViewOptions) => undefined);
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;

    const tour = tourForPage('/app/documents/doc-1', null, {
      waitingForApproval: false,
    });
    expect(tour).toBeTruthy();

    for (const step of tour!.steps) {
      const el = document.createElement('section');
      el.dataset.tour = step.target;
      el.getBoundingClientRect = () =>
        ({
          top: 40,
          left: 80,
          width: 200,
          height: 120,
          right: 280,
          bottom: 160,
          x: 80,
          y: 40,
          toJSON: () => ({}),
        }) as DOMRect;
      document.body.appendChild(el);
    }

    try {
      const steps = resolveSteps(tour!);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(scrollIntoView.mock.calls.length).toBe(0);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
      for (const step of tour!.steps) {
        document
          .querySelectorAll(`[data-tour="${step.target}"]`)
          .forEach((node) => node.remove());
      }
    }
  });
});
const { stepCardPlacement, stepCardAlign } = await import('./guided-tour');

describe('step card placement', () => {
  const window = { width: 1504, height: 740 };
  const card = { width: 380, height: 230 };

  test('keeps a step side that the card fits on', () => {
    const toolbarButton = { top: 40, left: 910, width: 60, height: 56 };
    expect(stepCardPlacement(toolbarButton, window, card, 'bottom')).toBe(
      'bottom'
    );
  });

  test('drops a step side the card would run off the screen on', () => {
    // The Comments panel runs from just under the header to the bottom of
    // the window, so a card below it opens above the top of the screen.
    const commentsPanel = { top: 40, left: 1085, width: 427, height: 708 };
    expect(stepCardPlacement(commentsPanel, window, card, 'bottom')).toBe(
      'left'
    );
  });

  test('drops a right side with too little room beside the writing page', () => {
    const writingPage = { top: 40, left: 332, width: 615, height: 608 };
    const narrow = { width: 1280, height: 640 };
    expect(stepCardPlacement(writingPage, narrow, card, 'right')).not.toBe(
      'right'
    );
  });

  test('uses the bottom right corner when no side has room', () => {
    const everything = { top: 0, left: 0, width: 1504, height: 740 };
    expect(stepCardPlacement(everything, window, card, 'left')).toBe('corner');
  });

  test('a card above or below an element on the right grows toward the middle', () => {
    expect(
      stepCardAlign({ top: 40, left: 910, width: 60, height: 56 }, window, 'bottom')
    ).toBe('end');
    expect(
      stepCardAlign({ top: 40, left: 100, width: 60, height: 56 }, window, 'bottom')
    ).toBe('start');
    expect(
      stepCardAlign({ top: 40, left: 910, width: 60, height: 56 }, window, 'left')
    ).toBe('start');
  });
});
