import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// No local drafts: every document hydrates from the server copy.
mock.module('~/utils/document-store', () => ({
  documentStore: { get: mock(async () => null) },
}));

const mounts: Array<{ docId: string; initialHtml: string }> = [];

mock.module('./editor', () => ({
  Editor: (props: { docId: string; initialHtml: string }) => {
    // Record each mount once (a mount is a new component instance).
    useState(() => {
      mounts.push({ docId: props.docId, initialHtml: props.initialHtml });
      return true;
    });
    return <div data-testid="editor">{props.initialHtml}</div>;
  },
}));

const { DocumentEditor } = await import('./document-editor');

async function flush() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    await Promise.resolve();
  });
}

function renderDoc(root: Root, docId: string, html: string) {
  act(() => {
    root.render(
      <DocumentEditor
        docId={docId}
        serverHtml={html}
        serverText={html.replace(/<[^>]+>/g, '')}
        serverUpdatedAt={new Date(1_000)}
        initialRevision={1}
        isEditable
        onBridgeReady={() => {}}
      />
    );
  });
}

describe('DocumentEditor when the teacher moves to the next student', () => {
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
      root = null;
    }
    document.body.innerHTML = '';
    mounts.length = 0;
  });

  it('shows the next student essay and never pairs one student id with another student essay', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    renderDoc(root, 'doc-luke', '<p>Luke essay</p>');
    await flush();
    expect(container.textContent).toContain('Luke essay');

    renderDoc(root, 'doc-philip', '<p>Philip essay</p>');
    await flush();

    expect(container.textContent).toContain('Philip essay');
    expect(container.textContent).not.toContain('Luke essay');
    for (const mount of mounts) {
      const expected =
        mount.docId === 'doc-luke' ? 'Luke essay' : 'Philip essay';
      expect(mount.initialHtml).toContain(expected);
    }
    expect(mounts.at(-1)?.docId).toBe('doc-philip');
  });
});
