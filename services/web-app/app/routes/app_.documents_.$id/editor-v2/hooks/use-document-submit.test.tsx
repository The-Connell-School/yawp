import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, type RefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { EditorBridge } from '../document-editor/use-editor-sync';

const toastError = mock();
const toastSuccess = mock();
mock.module('sonner', () => ({
  toast: { error: toastError, success: toastSuccess },
}));

// Route rendering tests replace this hook globally; exercise the real hook here.
const { useDocumentSubmit } = globalThis.__realModules['~/routes/app_.documents_.$id/hooks/use-document-submit'] as typeof import('./use-document-submit');

type SubmitApi = ReturnType<typeof useDocumentSubmit>;

function Harness({
  editorBridgeRef,
  requireEditorBridge = false,
  onReady,
  onSubmitted,
}: {
  editorBridgeRef: RefObject<EditorBridge | null>;
  requireEditorBridge?: boolean;
  onReady: (api: SubmitApi) => void;
  onSubmitted: (submission: {
    id: string;
    title: string;
    submittedAt: string;
  }) => void;
}) {
  onReady(
    useDocumentSubmit({
      documentId: 'doc-1',
      editorBridgeRef,
      requireEditorBridge,
      onSubmitted,
    })
  );
  return null;
}

describe('useDocumentSubmit', () => {
  let root: Root | null = null;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    document.body.innerHTML = '';
    toastError.mockReset();
    toastSuccess.mockReset();
  });

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
      root = null;
    }
    document.body.innerHTML = '';
    globalThis.fetch = originalFetch;
  });

  async function submitWithSaveStatus(
    status: 'synced' | 'offline' | 'auth-expired' | 'error' | 'unmounted',
    requireEditorBridge = false
  ) {
    const saveNow = mock(async () =>
      status === 'unmounted' ? 'synced' : status
    );
    const editorBridgeRef = {
      current:
        status === 'unmounted'
          ? null
          : {
              getContent: () => ({ html: '<p>latest</p>', text: 'latest' }),
              saveNow,
              removeCommentMark: () => false,
            },
    } as RefObject<EditorBridge>;
    const onSubmitted = mock();
    const fetchMock = mock(async () =>
      Response.json({
        submission: {
          id: 'sub-new',
          title: 'Revision',
          submittedAt: '2026-08-30T12:00:00.000Z',
        },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    let api: SubmitApi | null = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <Harness
          editorBridgeRef={editorBridgeRef}
          requireEditorBridge={requireEditorBridge}
          onReady={(value) => {
            api = value;
          }}
          onSubmitted={onSubmitted}
        />
      );
    });

    await act(async () => {
      await api?.submitNow('Revision');
    });

    return { saveNow, fetchMock, onSubmitted };
  }

  for (const status of ['offline', 'auth-expired', 'error'] as const) {
    it(`does not create a submission when the forced save ends ${status}`, async () => {
      const { saveNow, fetchMock, onSubmitted } =
        await submitWithSaveStatus(status);

      expect(saveNow).toHaveBeenCalledWith({ source: 'pre-submit-flush' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(onSubmitted).not.toHaveBeenCalled();
    });
  }

  it('submits only after the forced save reports synced', async () => {
    const { fetchMock, onSubmitted } = await submitWithSaveStatus('synced');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onSubmitted).toHaveBeenCalledWith({
      id: 'sub-new',
      title: 'Revision',
      submittedAt: '2026-08-30T12:00:00.000Z',
    });
  });

  it('keeps flag-off legacy mobile submission working when the editor tab is unmounted', async () => {
    const { saveNow, fetchMock, onSubmitted } =
      await submitWithSaveStatus('unmounted');

    expect(saveNow).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onSubmitted).toHaveBeenCalledWith({
      id: 'sub-new',
      title: 'Revision',
      submittedAt: '2026-08-30T12:00:00.000Z',
    });
  });

  it("plays the Yawp! celebration the submit response asks for", async () => {
    const saveNow = mock(async () => 'synced' as const);
    const editorBridgeRef = {
      current: { getContent: () => ({ html: '<p>x</p>', text: 'x' }), saveNow },
    } as unknown as RefObject<EditorBridge>;
    globalThis.fetch = mock(async () =>
      Response.json({
        submission: {
          id: 'sub-new',
          title: 'Essay',
          submittedAt: '2026-08-30T12:00:00.000Z',
        },
        yawpCelebration: { sound: false },
      })
    ) as unknown as typeof fetch;
    const heard: unknown[] = [];
    const listener = (event: Event) =>
      heard.push((event as CustomEvent).detail);
    window.addEventListener('yawp:student-submitted', listener);

    let api: SubmitApi | null = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <Harness
          editorBridgeRef={editorBridgeRef}
          onReady={(value) => {
            api = value;
          }}
          onSubmitted={mock()}
        />
      );
    });

    try {
      await act(async () => {
        await api?.submitNow();
      });
    } finally {
      window.removeEventListener('yawp:student-submitted', listener);
    }

    expect(heard).toEqual([{ sound: false }]);
  });

  it('redacts unknown submit API error messages in toasts', async () => {
    const saveNow = mock(async () => 'synced' as const);
    const editorBridgeRef = {
      current: {
        getContent: () => ({ html: '<p>x</p>', text: 'x' }),
        saveNow,
        removeCommentMark: () => false,
      },
    } as RefObject<EditorBridge>;
    const onSubmitted = mock();
    globalThis.fetch = mock(async () =>
      Response.json(
        { message: 'PrismaClientKnownRequestError: document_id unique' },
        { status: 500 },
      ),
    ) as unknown as typeof fetch;

    let api: SubmitApi | null = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <Harness
          editorBridgeRef={editorBridgeRef}
          onReady={(value) => {
            api = value;
          }}
          onSubmitted={onSubmitted}
        />,
      );
    });

    await act(async () => {
      await api?.submitNow();
    });

    expect(toastError).toHaveBeenCalledWith('Submission failed.');
    expect(toastError.mock.calls[0]?.[0]).not.toContain('Prisma');
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('shows whitelisted conflict copy from the submit API', async () => {
    const saveNow = mock(async () => 'synced' as const);
    const editorBridgeRef = {
      current: {
        getContent: () => ({ html: '<p>x</p>', text: 'x' }),
        saveNow,
        removeCommentMark: () => false,
      },
    } as RefObject<EditorBridge>;
    const onSubmitted = mock();
    globalThis.fetch = mock(async () =>
      Response.json(
        {
          message:
            'This document changed before it could be submitted. Please refresh and try again.',
        },
        { status: 409 },
      ),
    ) as unknown as typeof fetch;

    let api: SubmitApi | null = null;
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <Harness
          editorBridgeRef={editorBridgeRef}
          onReady={(value) => {
            api = value;
          }}
          onSubmitted={onSubmitted}
        />,
      );
    });

    await act(async () => {
      await api?.submitNow();
    });

    expect(toastError).toHaveBeenCalledWith(
      'This document changed before it could be submitted. Please refresh and try again.',
    );
  });

  it('blocks Revision Flow submission until its editor bridge is hydrated', async () => {
    const { saveNow, fetchMock, onSubmitted } = await submitWithSaveStatus(
      'unmounted',
      true
    );

    expect(saveNow).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      'Your revision is still loading. Wait for the editor to finish loading before submitting.'
    );
  });
});
