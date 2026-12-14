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
import type { SourcePacket } from '~/domain/source-packets/source-packet';
import { SourcePacketSideRail } from './source-packet-side-rail';

const packet: SourcePacket = {
  version: 1,
  libraryEntryId: 'p',
  title: 'Night lights',
  introduction: 'Towns are debating outdoor lighting.',
  task: 'Write an essay.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Park Service',
      introLine: 'From the Park Service.',
      citation: 'NPS.',
      mediaType: 'text',
      body: 'Dark skies.',
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'Council',
      introLine: 'An op-ed.',
      citation: 'Written for Yawp! practice.',
      mediaType: 'text',
      body: 'Dim the lights.',
      origin: 'original',
    },
  ],
};

let container: HTMLDivElement;
let root: Root;

function render(p: SourcePacket = packet) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <SourcePacketSideRail packet={p} storageKey="doc-1" comments={<p>The comments</p>} />
    )
  );
}

function tab(name: string) {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === name
  )!;
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('SourcePacketSideRail', () => {
  it('opens on the sources, with Comments one tab away', () => {
    render();
    expect(container.querySelector('[data-testid="source-packet-side-rail"]')).not.toBeNull();
    expect(container.textContent).toContain('Towns are debating outdoor lighting.');
    expect(container.textContent).not.toContain('The comments');
    act(() => tab('Comments').click());
    expect(container.textContent).toContain('The comments');
    act(() => tab('Sources').click());
    expect(container.textContent).toContain('Towns are debating outdoor lighting.');
  });

  it('calls a one-passage packet "Passage"', () => {
    render({ ...packet, sources: [packet.sources[0]] });
    expect(tab('Passage')).toBeTruthy();
  });

  it('has no collapse inside the rail: the tabs do that job', () => {
    render();
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (b) => b.getAttribute('aria-label') === 'Hide sources'
      )
    ).toBe(false);
  });
});
