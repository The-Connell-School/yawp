import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SourcePacket } from '~/domain/source-packets/source-packet';
import {
  readStoredSourceMarks,
  sourceMarksStorageKey,
  SourcePacketColumn,
} from './source-packet-column';

const packet: SourcePacket = {
  version: 1,
  libraryEntryId: 'test-packet',
  title: 'Night lights',
  introduction: 'Towns are debating outdoor lighting.',
  task: 'Write an essay that develops your position on outdoor lighting.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Park Service article',
      introLine: 'The following is excerpted from a National Park Service web page.',
      citation: 'National Park Service. "Night Skies." 2024.',
      mediaType: 'text',
      body: 'Half of the national parks have dark skies worth protecting.',
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'Earth at night',
      introLine: 'The following image is from NASA.',
      citation: 'NASA Earth Observatory, 2017.',
      mediaType: 'image',
      body: '',
      imageUrl: '/source-packets/test/earth.jpg',
      imageAlt: 'The United States at night, seen from space.',
      caption: 'City lights across the United States.',
      origin: 'public-domain',
    },
  ],
};

let container: HTMLDivElement;
let root: Root;

function render(withPacket: SourcePacket = packet) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(<SourcePacketColumn packet={withPacket} storageKey="doc-1" />)
  );
}

/** Rhetorical Analysis: one passage, no source letters (Dec 10). */
const passagePacket: SourcePacket = {
  ...packet,
  libraryEntryId: 'test-passage',
  sources: [{ ...packet.sources[0], title: 'Second Inaugural Address' }],
};

function button(name: string | RegExp) {
  const all = Array.from(container.querySelectorAll('button'));
  return all.find((b) =>
    typeof name === 'string'
      ? b.getAttribute('aria-label') === name || b.textContent?.trim() === name
      : name.test(b.getAttribute('aria-label') ?? b.textContent ?? '')
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('SourcePacketColumn', () => {
  it('opens on the prompt, with a tab for every source', () => {
    render();
    expect(container.textContent).toContain('Towns are debating outdoor lighting.');
    expect(container.textContent).toContain(packet.task);
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Prompt',
      'Source A: Park Service article',
      'Source B: Earth at night',
    ]);
  });

  it('shows a source with its intro line, text, and citation', () => {
    render();
    act(() => button('Source A: Park Service article')!.click());
    expect(container.textContent).toContain(packet.sources[0].introLine);
    expect(container.textContent).toContain(packet.sources[0].body);
    expect(container.textContent).toContain(packet.sources[0].citation);
  });

  it('shows an image source as a picture with its caption', () => {
    render();
    act(() => button('Source B: Earth at night')!.click());
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/source-packets/test/earth.jpg');
    expect(img?.getAttribute('alt')).toBe(packet.sources[1].imageAlt!);
    expect(container.textContent).toContain('City lights across the United States.');
  });

  it('collapses to a narrow bar and opens again, keeping the essay in place', () => {
    render();
    act(() => button('Hide sources')!.click());
    expect(container.querySelector('[data-testid="source-packet-column"]')?.getAttribute('data-collapsed')).toBe('true');
    expect(container.textContent).not.toContain(packet.task);
    act(() => button('Show sources')!.click());
    expect(container.textContent).toContain(packet.task);
  });

  it('opens full screen and closes with Escape', () => {
    render();
    act(() => button('Full screen')!.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps the reader on the same source after collapsing and reopening', () => {
    render();
    act(() => button('Source A: Park Service article')!.click());
    act(() => button('Hide sources')!.click());
    act(() => button('Show sources')!.click());
    expect(container.textContent).toContain(packet.sources[0].citation);
  });

  it('shows highlights saved for this document, and ignores broken entries', () => {
    window.localStorage.setItem(
      sourceMarksStorageKey('doc-1'),
      JSON.stringify([
        { id: 'm1', sourceId: 'a', kind: 'highlight', start: 0, end: 4, quote: 'Half', note: '', createdAt: 1 },
        { id: 'bad', kind: 'scribble' },
      ])
    );
    expect(readStoredSourceMarks('doc-1').map((m) => m.id)).toEqual(['m1']);
    render();
    act(() => button('Source A: Park Service article')!.click());
    const marked = container.querySelector('[data-mark-kind="highlight"]');
    expect(marked?.textContent).toBe('Half');
  });

  it('calls a one-source packet "the passage" and drops the source letter', () => {
    render(passagePacket);
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Prompt',
      'Passage: Second Inaugural Address',
    ]);
    expect(container.textContent).toContain('Passage');
    expect(container.textContent).not.toContain('Source A');
    act(() => button('Passage: Second Inaugural Address')!.click());
    expect(container.textContent).toContain(packet.sources[0].citation);
    act(() => button('Hide passage')!.click());
    act(() => button('Show passage')!.click());
    expect(container.textContent).toContain(packet.sources[0].citation);
  });
});
