// A minimal localStorage rather than registering happy-dom: these tests
// need nothing else from the DOM, and registering here would change the
// global environment for every other test file sharing the process.
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, String(value)),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
}

import { beforeEach, describe, expect, it } from 'bun:test';
import {
  APP_INTERNAL_COPY_KEY,
  markInternalCopy,
  wasCopiedInsideApp,
} from './internal-copy';

describe('internal copy provenance', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('treats a paste as external when nothing was copied in the app', () => {
    expect(wasCopiedInsideApp('some text from elsewhere')).toBe(false);
  });

  it('recognizes a paste of exactly what was copied in the app', () => {
    markInternalCopy('a paragraph the student copied');
    expect(wasCopiedInsideApp('a paragraph the student copied')).toBe(true);
  });

  it('recognizes the same in-app text pasted more than once', () => {
    // A student who copies one passage and pastes it in two places must not
    // trip an alert on the second paste.
    markInternalCopy('a paragraph the student copied');

    expect(wasCopiedInsideApp('a paragraph the student copied')).toBe(true);
    expect(wasCopiedInsideApp('a paragraph the student copied')).toBe(true);
    expect(wasCopiedInsideApp('a paragraph the student copied')).toBe(true);
  });

  it('ignores whitespace differences between the selection and the clipboard', () => {
    markInternalCopy('first line\n\nsecond line');
    expect(wasCopiedInsideApp('first line\nsecond line  ')).toBe(true);
  });

  it('does not suppress a paste when the copied text could not be read', () => {
    // An unreadable copy can't be matched to anything. Treating it as a
    // wildcard silently swallowed the next real outside paste (Dec 2026).
    markInternalCopy('');

    expect(wasCopiedInsideApp('an essay pasted from outside')).toBe(false);
  });

  it('does not suppress a paste when the stored value predates content matching', () => {
    // A tab that was open across an older deploy can still hold a boolean.
    localStorage.setItem(APP_INTERNAL_COPY_KEY, 'true');

    expect(wasCopiedInsideApp('an essay pasted from outside')).toBe(false);
  });

  it('flags a paste that does not match the last in-app copy', () => {
    // Copying a few words in the app must not hide the next outside paste.
    markInternalCopy('a class code');

    expect(wasCopiedInsideApp('a whole essay copied from another site')).toBe(
      false
    );
  });

  it('keeps the in-app record after a non-matching paste', () => {
    markInternalCopy('a paragraph the student copied');

    expect(wasCopiedInsideApp('something from outside')).toBe(false);
    expect(wasCopiedInsideApp('a paragraph the student copied')).toBe(true);
  });

  it('replaces the record when a newer in-app copy happens', () => {
    markInternalCopy('first copy');
    markInternalCopy('second copy');

    expect(wasCopiedInsideApp('second copy')).toBe(true);
  });
});
