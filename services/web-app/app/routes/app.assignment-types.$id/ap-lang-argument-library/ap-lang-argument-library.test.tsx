import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AP_LANG_ARGUMENT_PROMPTS } from '~/domain/ap-lang/argument-prompts';
import { ApLangArgumentLibrary } from './ap-lang-argument-library';

let container: HTMLDivElement;
let root: Root;

function render(locked = false) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const onSelectPrompt = mock(() => {});
  act(() =>
    root.render(
      <ApLangArgumentLibrary
        prompts={AP_LANG_ARGUMENT_PROMPTS}
        onSelectPrompt={onSelectPrompt}
        assignmentCreationLocked={locked}
      />
    )
  );
  return { onSelectPrompt };
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ApLangArgumentLibrary', () => {
  it('lists prompts with the idea and the question', () => {
    render();
    const first = AP_LANG_ARGUMENT_PROMPTS[0];
    expect(container.textContent).toContain('Prompt Library');
    expect(container.textContent).toContain(first.title);
    expect(container.textContent).toContain(first.task);
  });

  it('starts an assignment with the full prompt text', () => {
    const { onSelectPrompt } = render();
    const useButton = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Use prompt'
    );
    act(() => useButton!.click());
    expect(onSelectPrompt).toHaveBeenCalledTimes(1);
    const arg = (onSelectPrompt.mock.calls[0] as unknown as [{ title: string; prompt: string }])[0];
    expect(arg.title).toBe(AP_LANG_ARGUMENT_PROMPTS[0].title);
    expect(arg.prompt).toContain(AP_LANG_ARGUMENT_PROMPTS[0].task);
  });

  it('does nothing when creation is locked', () => {
    const { onSelectPrompt } = render(true);
    Array.from(container.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Use prompt')
      ?.click();
    expect(onSelectPrompt).not.toHaveBeenCalled();
  });
});
