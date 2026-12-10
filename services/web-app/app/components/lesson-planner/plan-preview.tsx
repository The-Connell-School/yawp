/**
 * Preview the lesson plan PDF (Kevin, Dec 10). The plan's PDF is the cleanest
 * way to see the lesson, and it used to be something a teacher could only
 * download and then open. Preview shows it on the page, in the browser's own
 * PDF viewer, with Download and a new tab one click away.
 */
import { useState } from 'react';
import { Eye, ExternalLink, FileDown, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '~/components/ui/dialog';
import { DownloadLink } from '~/components/lesson-planner/download-link';
import { PLAN_PREVIEW_QUERY } from '~/domain/lesson-planner/pdf-disposition';
import { cn } from '~/utils/misc';

const ACTION =
  'inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-foreground/5';

export function PlanPreviewButton({
  conversationId,
  className,
}: {
  conversationId: string;
  /** The row's own button style, so Preview sits with Word and PDF. */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const pdf = `/app/lesson-planner/${conversationId}/plan.pdf`;
  const inline = `${pdf}?${PLAN_PREVIEW_QUERY}`;

  return (
    <>
      <button
        type="button"
        data-testid="plan-preview"
        className={cn('inline-flex items-center justify-center gap-1.5', className)}
        onClick={() => {
          setLoaded(false);
          setOpen(true);
        }}
      >
        <Eye size={14} aria-hidden />
        Preview
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-testid="plan-preview-dialog"
          className="flex h-[92vh] w-[96vw] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl"
        >
          <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 pr-12">
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base">Lesson plan</DialogTitle>
              <DialogDescription className="text-xs">
                The PDF as it prints. Download it or open it in a new tab.
              </DialogDescription>
            </div>
            <DownloadLink href={pdf} testId="plan-preview-download" className={ACTION}>
              <span className="inline-flex items-center gap-1.5">
                <FileDown size={13} aria-hidden />
                Download PDF
              </span>
            </DownloadLink>
            <a
              href={inline}
              target="_blank"
              rel="noopener"
              data-testid="plan-preview-new-tab"
              className={ACTION}
            >
              <ExternalLink size={13} aria-hidden />
              Open in a new tab
            </a>
          </div>
          <div className="relative min-h-0 flex-1 bg-neutral-100 dark:bg-neutral-900">
            {loaded ? null : (
              // The plan is made on the spot, which can take a few seconds.
              <div
                data-testid="plan-preview-loading"
                className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground"
              >
                <Loader2 size={16} className="animate-spin" aria-hidden />
                Preparing your lesson plan…
              </div>
            )}
            <iframe
              data-testid="plan-preview-frame"
              title="Lesson plan PDF"
              src={`${inline}#view=FitH&navpanes=0`}
              onLoad={() => setLoaded(true)}
              className={cn('h-full w-full border-0', !loaded && 'opacity-0')}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
