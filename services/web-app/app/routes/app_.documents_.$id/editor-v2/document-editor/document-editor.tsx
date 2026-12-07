import { useEffect, useState, type ReactNode } from 'react';
import { scheduleAfterHydration } from '~/utils/schedule-after-hydration';
import { documentStore } from '~/utils/document-store';
import type { SyncStatus } from '~/utils/sync-service';
import { Editor } from './editor';
import { normalizeDocumentEditorHtml } from '../../document-editor/normalize-document-html';
import type { EditorBridge } from './use-editor-sync';
import type { AssignmentPrompt } from './assignment-prompt-banner';
import type { PageWidthMode } from './toolbar-controls';

export type { AssignmentPrompt } from './assignment-prompt-banner';

type Props = {
  docId: string;
  assignment?: AssignmentPrompt | null;
  serverHtml: string;
  serverText: string;
  serverUpdatedAt: string | Date;
  initialRevision: number;
  isEditable: boolean;
  /** Grading teachers always load server HTML so comment marks match the DB. */
  teacherCommenting?: boolean;
  canUploadImages?: boolean;
  onBridgeReady: (bridge: EditorBridge | null) => void;
  onSyncStatusChange?: (status: SyncStatus) => void;
  onSubmittableContentChange?: (submittable: boolean) => void;
  onCommentDraft?: (draft: { id: string; excerpt: string }) => void;
  onCommentCreated?: (comment: unknown) => void;
  marginComments?: ReactNode;
  pageWidth?: PageWidthMode;
  onPageWidthChange?: (mode: PageWidthMode) => void;
  submissionViewBanner?: ReactNode;
  /** When set, skip IndexedDB and mount this snapshot (submission preview). */
  snapshotContent?: { html: string; text: string } | null;
};

type HydratedContent = {
  html: string;
  text: string;
  source: 'server' | 'local' | 'snapshot';
  /** The document this content belongs to. */
  docId: string;
};

export function EditorLoadingShell() {
  return (
    <div
      className="flex h-full w-full min-w-0 flex-col overflow-hidden"
      data-testid="document-editor-loading"
      aria-busy="true"
    >
      <p className="sr-only">Loading editor…</p>
      <div className="doc-editor-toolbar-glass mx-4 mt-2 h-[42px] opacity-60" />
      <div className="doc-editor-scroll flex-1">
        <article className="doc-editor-loading-page opacity-70">
          <div className="space-y-3" aria-hidden>
            <div className="h-3 w-[92%] rounded bg-muted" />
            <div className="h-3 w-[88%] rounded bg-muted" />
            <div className="h-3 w-[75%] rounded bg-muted" />
          </div>
        </article>
      </div>
    </div>
  );
}

export function DocumentEditor({
  docId,
  assignment,
  serverHtml,
  serverText,
  serverUpdatedAt,
  initialRevision,
  isEditable,
  teacherCommenting = false,
  canUploadImages = false,
  onBridgeReady,
  onSyncStatusChange,
  onSubmittableContentChange,
  onCommentDraft,
  onCommentCreated,
  marginComments,
  pageWidth,
  onPageWidthChange,
  submissionViewBanner,
  snapshotContent = null,
}: Props) {
  const [hydratedState, setHydrated] = useState<HydratedContent | null>(() =>
    snapshotContent
      ? {
          html: snapshotContent.html,
          text: snapshotContent.text,
          source: 'snapshot',
          docId,
        }
      : null
  );
  // When a teacher moves to the next student, docId changes before the new
  // content is hydrated. Never hand the previous student's essay to an editor
  // that saves under the new student's docId: show the loading state until
  // content for this exact document is ready.
  const hydrated = hydratedState?.docId === docId ? hydratedState : null;

  useEffect(() => {
    if (snapshotContent) {
      scheduleAfterHydration(() => {
        setHydrated({
          docId,
          html: snapshotContent.html,
          text: snapshotContent.text,
          source: 'snapshot',
        });
      });
      return;
    }
    if (teacherCommenting) {
      scheduleAfterHydration(() => {
        setHydrated({
          docId,
          html: serverHtml,
          text: serverText,
          source: 'server',
        });
      });
      return;
    }
    let cancelled = false;
    documentStore
      .get(docId)
      .then((entry) => {
        if (cancelled) return;
        scheduleAfterHydration(() => {
          if (cancelled) return;
          if (entry && entry.updatedAt > new Date(serverUpdatedAt).getTime()) {
            setHydrated({
              docId,
              html: entry.html,
              text: entry.text,
              source: 'local',
            });
          } else {
            setHydrated({
              docId,
              html: serverHtml,
              text: serverText,
              source: 'server',
            });
          }
        });
      })
      .catch(() => {
        if (!cancelled) {
          scheduleAfterHydration(() => {
            if (cancelled) return;
            setHydrated({
              docId,
              html: serverHtml,
              text: serverText,
              source: 'server',
            });
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    docId,
    teacherCommenting,
    serverHtml,
    serverText,
    snapshotContent?.html,
    snapshotContent?.text,
  ]);

  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-hidden">
        {!hydrated ? (
          <EditorLoadingShell />
        ) : (
          <Editor
            key={
              hydrated.source === 'snapshot'
                ? `snapshot-${docId}-${hydrated.html.length}`
                : docId
            }
            docId={docId}
            initialHtml={normalizeDocumentEditorHtml(hydrated.html)}
            initialRevision={initialRevision}
            isEditable={isEditable && hydrated.source !== 'snapshot'}
            teacherCommenting={teacherCommenting}
            canUploadImages={canUploadImages}
            onBridgeReady={onBridgeReady}
            onSyncStatusChange={onSyncStatusChange}
            onSubmittableContentChange={onSubmittableContentChange}
            onCommentDraft={onCommentDraft}
            onCommentCreated={onCommentCreated}
            assignment={assignment}
            marginComments={marginComments}
            pageWidth={pageWidth}
            onPageWidthChange={onPageWidthChange}
            submissionViewBanner={submissionViewBanner}
          />
        )}
      </div>
    </div>
  );
}
