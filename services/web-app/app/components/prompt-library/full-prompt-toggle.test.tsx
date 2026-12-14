import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FullPromptToggle } from './full-prompt-toggle';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

function button(name: string) {
  return Array.from(container!.querySelectorAll('button')).find(
    (b) => b.textContent === name
  ) as HTMLButtonElement;
}

describe('FullPromptToggle', () => {
  it('hides the prompt until opened, then shows the exact text', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(<FullPromptToggle text={'Line one.\n\nIn your essay, take a position.'} />));
    expect(container.querySelector('[data-testid="full-prompt"]')).toBeNull();
    act(() => button('Show full prompt').click());
    expect(container.querySelector('[data-testid="full-prompt"]')!.textContent).toBe(
      'Line one.\n\nIn your essay, take a position.'
    );
    act(() => button('Hide full prompt').click());
    expect(container.querySelector('[data-testid="full-prompt"]')).toBeNull();
  });
});
