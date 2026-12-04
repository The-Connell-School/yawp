import { GlobalRegistrator } from '@happy-dom/global-registrator';
try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useInternalCopyMarker } from './useInternalCopyMarker';
import {
  APP_INTERNAL_COPY_KEY,
  wasCopiedInsideApp,
} from '~/utils/internal-copy';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mountMarker() {
  function Harness() {
    useInternalCopyMarker();
    return null;
  }

  const localContainer = document.createElement('div');
  document.body.appendChild(localContainer);
  const localRoot = createRoot(localContainer);
  act(() => {
    localRoot.render(createElement(Harness));
  });
  return { root: localRoot, container: localContainer };
}

function selectText(node: Node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function fireCopyOrCut(type: 'copy' | 'cut', target: EventTarget = document) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe('useInternalCopyMarker', () => {
  beforeEach(() => {
    localStorage.clear();
    const mounted = mountMarker();
    root = mounted.root;
    container = mounted.container;
  });

  afterEach(() => {
    if (root) act(() => root!.unmount());
    if (container) container.remove();
    localStorage.clear();
    document.body.innerHTML = '';
    root = null;
    container = null;
  });

  it('marks a copy from any surface in the app, not just a document editor', () => {
    const classPageCell = document.createElement('td');
    classPageCell.textContent = 'an assignment prompt on the class page';
    document.body.appendChild(classPageCell);

    selectText(classPageCell);
    fireCopyOrCut('copy', classPageCell);

    expect(localStorage.getItem(APP_INTERNAL_COPY_KEY)).not.toBeNull();
    expect(wasCopiedInsideApp('an assignment prompt on the class page')).toBe(
      true
    );
    classPageCell.remove();
  });

  it('marks a cut from any surface in the app', () => {
    fireCopyOrCut('cut');
    expect(localStorage.getItem(APP_INTERNAL_COPY_KEY)).not.toBeNull();
  });

  it('records nothing when nothing was copied', () => {
    expect(localStorage.getItem(APP_INTERNAL_COPY_KEY)).toBeNull();
  });

  it('keeps the record across a route change (the hook stays mounted in the layout)', () => {
    const prompt = document.createElement('p');
    prompt.textContent = 'a prompt copied on another page';
    document.body.appendChild(prompt);
    selectText(prompt);
    fireCopyOrCut('copy');
    // No unmount here — the root layout does not remount between routes,
    // which is the whole point of hoisting the listeners out of the editor.
    expect(wasCopiedInsideApp('a prompt copied on another page')).toBe(true);
  });

  it('reads the copied text from a focused textarea', () => {
    // Inputs and textareas keep their selection out of window.getSelection().
    const box = document.createElement('textarea');
    box.value = 'my own sentence from the tutor box';
    document.body.appendChild(box);
    box.focus();
    box.setSelectionRange(0, box.value.length);

    fireCopyOrCut('copy', box);

    expect(wasCopiedInsideApp('my own sentence from the tutor box')).toBe(true);
  });

  it('does not hide an outside paste after an unrelated in-app copy', () => {
    const code = document.createElement('span');
    code.textContent = 'ABC123';
    document.body.appendChild(code);
    selectText(code);
    fireCopyOrCut('copy');

    expect(wasCopiedInsideApp('a full essay copied from another site')).toBe(
      false
    );
  });

  it('survives an editor mounting and unmounting underneath it', () => {
    fireCopyOrCut('copy');

    // A second marker mounting and unmounting (as a nested surface might)
    // must not tear down the layout-level listeners.
    const nested = mountMarker();
    act(() => nested.root.unmount());
    nested.container.remove();

    fireCopyOrCut('copy');
    expect(localStorage.getItem(APP_INTERNAL_COPY_KEY)).not.toBeNull();
  });

  it('stops marking once the layout itself unmounts', () => {
    act(() => root!.unmount());
    container!.remove();
    root = null;
    container = null;

    fireCopyOrCut('copy');
    expect(localStorage.getItem(APP_INTERNAL_COPY_KEY)).toBeNull();
  });
});
