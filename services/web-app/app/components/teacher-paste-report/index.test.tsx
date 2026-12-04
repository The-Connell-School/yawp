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
import { TeacherPasteReport } from './index';

const originalFetch = globalThis.fetch;

function renderWithContent(contentRoot: HTMLElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(
      <TeacherPasteReport
        enabled
        documentId="doc-1"
        contentRoot={contentRoot}
      >
        <p>Teacher comments</p>
      </TeacherPasteReport>
    );
  });

  return root;
}

describe('TeacherPasteReport', () => {
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => root!.unmount());
      root = null;
    }
    document.body.innerHTML = '';
    globalThis.fetch = originalFetch;
  });

  it('shows a quiet empty state when the document has no pasted text', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(JSON.stringify({ events: [], nextCursor: null }), {
          status: 200,
        })
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.textContent = 'Original student writing with no paste marks.';

    root = renderWithContent(contentRoot);
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(
      document.querySelector('[data-testid="paste-report-empty"]')
    ).not.toBeNull();
    expect(document.body.textContent).toContain('No pasted text found');
    expect(document.body.textContent).not.toContain('Pasted amount unknown');
    expect(
      document.querySelector('[data-testid="paste-highlight-all"]')
    ).toBeNull();
  });

  it('shows persisted paste events even when no linked text remains', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            events: [
              {
                id: 'paste_12345678-1234-4321-8123-123456789abc',
                createdAt: '2026-10-13T12:34:56.000Z',
                textLength: 240,
                sourceUrl: null,
              },
            ],
            nextCursor: null,
          }),
          { status: 200 }
        )
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.textContent =
      'The pasted passage was later edited until the linked span disappeared.';

    root = renderWithContent(contentRoot);
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(
      document.querySelector('[data-testid="paste-report-empty"]')
    ).toBeNull();
    expect(document.body.textContent).toContain('All pasting events');
    expect(document.body.textContent).toContain('240 characters');
    expect(document.body.textContent).toContain('No longer in this draft');

    // Every event can be clicked, even one whose text is gone.
    const button = document.querySelector<HTMLButtonElement>(
      '[data-testid="paste-event-paste_12345678-1234-4321-8123-123456789abc"]'
    );
    expect(button?.disabled).toBe(false);
    act(() => button!.click());
    expect(button?.getAttribute('aria-pressed')).toBe('true');
    expect(button?.textContent).toContain('deleted or typed over this text');
  });

  it('lets an earlier (pre-link) event highlight legacy marked text', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            events: [
              {
                id: 'clegacyevent0001',
                createdAt: '2026-09-10T12:00:00.000Z',
                textLength: 220,
                sourceUrl: null,
              },
            ],
            nextCursor: null,
          }),
          { status: 200 }
        )
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.innerHTML =
      '<p>Typed <span data-pasted-source="external">legacy paste</span></p>';
    document.body.appendChild(contentRoot);

    root = renderWithContent(contentRoot);
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    const button = document.querySelector<HTMLButtonElement>(
      '[data-testid="paste-event-clegacyevent0001"]'
    );
    expect(button?.disabled).toBe(false);
    expect(button?.textContent).toContain('Show in document');
    expect(document.body.textContent).not.toContain(
      'Earlier event; position unavailable'
    );
  });

  it('does not show the empty state before the event query resolves', async () => {
    let resolveFetch!: (response: Response) => void;
    globalThis.fetch = mock(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.textContent = 'No linked marks are visible yet.';

    root = renderWithContent(contentRoot);

    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(
      document.querySelector('[data-testid="paste-report-empty"]')
    ).toBeNull();
    expect(document.body.textContent).not.toContain('No pasted text found');

    await act(async () => {
      resolveFetch(
        new Response(JSON.stringify({ events: [], nextCursor: null }), {
          status: 200,
        })
      );
      await Promise.resolve();
    });

    expect(
      document.querySelector('[data-testid="paste-report-empty"]')
    ).not.toBeNull();
  });

  it('shows the fetch error instead of an empty state when events are unknown', async () => {
    globalThis.fetch = mock(
      async () => new Response('unavailable', { status: 503 })
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.textContent = 'No linked marks are visible after the failure.';

    root = renderWithContent(contentRoot);
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(
      document.querySelector('[data-testid="paste-report-empty"]')
    ).toBeNull();
    expect(document.body.textContent).not.toContain('No pasted text found');
    expect(document.body.textContent).toContain(
      'The pasting events could not be loaded'
    );
  });

  it('can highlight pasted text even when no pastes were recorded', async () => {
    // Text marked as pasted can outlive its recorded event (for example, an
    // event that never reached the server). The teacher still needs to see it.
    globalThis.fetch = mock(
      async () =>
        new Response(JSON.stringify({ events: [], nextCursor: null }), {
          status: 200,
        })
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.innerHTML =
      '<p><span data-pasted-source="external" data-paste-event-id="paste_12345678-1234-4321-8123-123456789abc">An essay pasted in.</span></p>';
    document.body.appendChild(contentRoot);

    root = renderWithContent(contentRoot);
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(document.body.textContent).toContain('All of this draft');
    expect(document.body.textContent).not.toContain('Lower-bound');
    expect(document.body.textContent).not.toContain('Marked text');
    const highlight = document.querySelector<HTMLButtonElement>(
      '[data-testid="paste-highlight-all"]'
    );
    expect(highlight?.textContent).toContain('Highlight pasted text');
    act(() => highlight!.click());
    expect(highlight?.getAttribute('aria-pressed')).toBe('true');
    expect(highlight?.textContent).toContain('Hide highlights');
  });

  it('says submission, not snapshot, on a submitted version', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(JSON.stringify({ events: [], nextCursor: null }), {
          status: 200,
        })
    ) as unknown as typeof fetch;
    const contentRoot = document.createElement('div');
    contentRoot.textContent = 'Original writing.';
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <TeacherPasteReport enabled submissionId="sub-1" contentRoot={contentRoot}>
          <p>Comments</p>
        </TeacherPasteReport>
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      document
        .querySelector<HTMLButtonElement>('[aria-label="Pasted text report"]')
        ?.click();
    });

    expect(document.body.textContent).toContain('this submission');
    expect(document.body.textContent).not.toContain('snapshot');
  });
});
