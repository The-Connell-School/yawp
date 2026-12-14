import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { Button } from '~/components/ui/button';
import { AssignmentPromptAttachment } from '~/components/assignments/assignment-prompt-attachment';
import { formatDateOnly } from '~/utils/date-only';
import { documentStore } from '~/utils/document-store';
import type { SyncStatus } from '~/utils/sync-service';
import { Editor } from './editor';
import { normalizeDocumentEditorHtml } from './normalize-document-html';
import type { EditorBridge } from './use-editor-sync';

const PROMPT_EXPANDED_MAX_HEIGHT = 'calc(50vh - 28px)';

export type AssignmentPrompt = {
  id: string;
  title: string | null;
  prompt: string | null;
  promptAttachmentName?: string | null;
  dueDate?: string | Date | null;
};

type Props = {
  docId: string;
  assignment?: AssignmentPrompt | null;
  serverHtml: string;
  serverText: string;
  serverUpdatedAt: string | Date;
  initialRevision: number;
  isEditable: boolean;
  canUploadImages?: boolean;
  onBridgeReady: (bridge: EditorBridge | null) => void;
  onSyncStatusChange?: (status: SyncStatus) => void;
  onSubmittableContentChange?: (submittable: boolean) => void;
  onCommentCreated?: (comment: unknown) => void;
};

type HydratedContent = {
  /** The document this content belongs to. */
  docId: string;
  html: string;
  text: string;
  source: 'server' | 'local';
};

export function DocumentEditor({
  docId,
  assignment,
  serverHtml,
  serverText,
  serverUpdatedAt,
  initialRevision,
  isEditable,
  canUploadImages = false,
  onBridgeReady,
  onSyncStatusChange,
  onSubmittableContentChange,
  onCommentCreated,
}: Props) {
  const [hydratedState, setHydrated] = useState<HydratedContent | null>(null);
  // When a teacher moves to the next student, docId changes before the new
  // content is hydrated. Never hand the previous student's essay to an editor
  // that saves under the new student's docId: show the loading state until
  // content for this exact document is ready.
  const hydrated = hydratedState?.docId === docId ? hydratedState : null;

  // IDB-aware hydration: pick whichever source is newer.
  // Runs once on mount per docId.
  useEffect(() => {
    let cancelled = false;
    documentStore
      .get(docId)
      .then((entry) => {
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
      })
      .catch(() => {
        if (!cancelled) {
          setHydrated({
            docId,
            html: serverHtml,
            text: serverText,
            source: 'server',
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden">
      <AssignmentPromptBanner docId={docId} assignment={assignment} />
      <div className="min-h-0 flex-1 overflow-hidden">
        {!hydrated ? (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            Loading editor…
          </div>
        ) : (
          <Editor
            // A new document always gets a new editor instance. TipTap reads
            // initialHtml only when it is created.
            key={docId}
            docId={docId}
            initialHtml={normalizeDocumentEditorHtml(hydrated.html)}
            initialRevision={initialRevision}
            isEditable={isEditable}
            canUploadImages={canUploadImages}
            onBridgeReady={onBridgeReady}
            onSyncStatusChange={onSyncStatusChange}
            onSubmittableContentChange={onSubmittableContentChange}
            onCommentCreated={onCommentCreated}
          />
        )}
      </div>
    </div>
  );
}

function AssignmentPromptBanner({
  docId,
  assignment,
}: {
  docId: string;
  assignment?: AssignmentPrompt | null;
}) {
  const [isCollapsed, setIsCollapsed] = useLocalStorage(
    `assignmentPromptCollapsed-${docId}`,
    false
  );

  if (!assignment?.prompt?.trim()) return null;

  return (
    <div
      className="shrink-0 border-b bg-background"
      data-testid="assignment-prompt-panel"
      data-tour="doc-prompt"
    >
      <div
        className="flex items-center justify-between gap-8 py-1 pl-4 pr-2"
        data-testid="assignment-prompt-header"
      >
        <div className="flex h-[32px] w-full min-w-0 items-center gap-1">
          <div className="flex min-w-0 flex-grow items-center gap-2">
            <span className="shrink-0 text-sm text-muted-foreground">
              Assignment prompt
            </span>
            <span className="min-w-0 truncate text-sm font-bold text-foreground/80">
              {assignment.title?.trim() || 'Untitled Assignment'}
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          className="min-w-8"
          aria-label={
            isCollapsed
              ? 'Expand assignment prompt'
              : 'Collapse assignment prompt'
          }
          onClick={() => setIsCollapsed((value) => !value)}
        >
          {isCollapsed ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </Button>
      </div>
      {!isCollapsed ? (
        // Same gutter as the header above it, so the assignment title and the
        // prompt text start on one line.
        <div className="pb-2 pl-4 pr-4">
          <div
            className="overflow-y-auto whitespace-pre-wrap text-sm text-foreground/90"
            style={{ maxHeight: PROMPT_EXPANDED_MAX_HEIGHT }}
          >
            {assignment.prompt}
          </div>
          {assignment.promptAttachmentName ? (
            <div className="mt-2">
              <AssignmentPromptAttachment
                assignmentId={assignment.id}
                fileName={assignment.promptAttachmentName}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
