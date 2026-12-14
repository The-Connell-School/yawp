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
import type { SourcePacket } from '~/domain/source-packets/source-packet';
import { SourcePacketLibrary } from './source-packet-library';

const packet: SourcePacket = {
  version: 1,
  libraryEntryId: 'night-lights',
  title: 'Outdoor lighting',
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
      origin: 'public-domain',
    },
  ],
};

let container: HTMLDivElement;
let root: Root;

function render(props: Partial<Parameters<typeof SourcePacketLibrary>[0]> = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const onSelectPacket = (props.onSelectPacket ?? mock(() => {})) as ReturnType<typeof mock>;
  act(() =>
    root.render(
      <SourcePacketLibrary packets={[packet]} onSelectPacket={onSelectPacket} {...props} />
    )
  );
  return { onSelectPacket };
}

function button(text: string) {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === text
  );
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('SourcePacketLibrary', () => {
  it('lists each packet with its title, its intro, and how many sources it has', () => {
    render();
    expect(container.textContent).toContain('Source Packet Library');
    expect(container.textContent).toContain('Outdoor lighting');
    expect(container.textContent).toContain('Towns are debating outdoor lighting.');
    expect(container.textContent).toContain('2 sources');
  });

  it('opens the source list in place', () => {
    render();
    expect(container.textContent).not.toContain('Source A: Park Service article');
    act(() => button('Show sources')!.click());
    expect(container.textContent).toContain('Source A: Park Service article');
    expect(container.textContent).toContain('Source B: Earth at night (image)');
  });

  it('starts an assignment with the packet when the teacher clicks Use prompt', () => {
    const { onSelectPacket } = render();
    act(() => button('Use prompt')!.click());
    expect(onSelectPacket).toHaveBeenCalledTimes(1);
    expect(onSelectPacket.mock.calls[0][0]).toBe(packet);
  });

  it('does nothing when creation is locked', () => {
    const { onSelectPacket } = render({ assignmentCreationLocked: true });
    button('Use prompt')?.click();
    expect(onSelectPacket).not.toHaveBeenCalled();
  });

  it('calls a library of one-passage packets a Passage Library', () => {
    const passage: SourcePacket = {
      ...packet,
      libraryEntryId: 'second-inaugural',
      title: "Lincoln's Second Inaugural (1865)",
      sources: [{ ...packet.sources[0], title: 'Second Inaugural Address' }],
    };
    render({ packets: [passage] });
    expect(container.textContent).toContain('Passage Library');
    expect(container.textContent).toContain('1 passage');
    expect(container.textContent).toContain('Passage: Second Inaugural Address');
    expect(container.textContent).not.toContain('Show sources');
  });
});

