/**
 * A piece of teaching material, as a thing rather than as text to copy out.
 *
 * The teacher's next move is almost always the same — put it in the stack so
 * it prints — so that button is the loudest part of the card. The material
 * itself is collapsed by default: a lesson with a handout, a sample paragraph
 * and an exit ticket should still read as a lesson.
 */
import { useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  ChevronDown,
  ClipboardCheck,
  FileText,
  Key,
  ListChecks,
  NotebookPen,
  Plus,
  Check,
  PenLine,
  Presentation,
} from 'lucide-react';
import { MarkdownContent } from './assistant-markdown';
import { handoutPreviewMarkdown } from '~/domain/lesson-planner/handout-preview';
import {
  MATERIAL_KIND_LABELS,
  materialAnchor,
  type ArtifactKind,
  type LessonMaterial,
} from '~/domain/lesson-planner/lesson-material';
import { cn } from '~/utils/misc';

const KIND_ICON: Record<ArtifactKind, typeof FileText> = {
  handout: FileText,
  sample: PenLine,
  'exit-ticket': ClipboardCheck,
  'answer-key': Key,
  rubric: ListChecks,
  notes: NotebookPen,
  // A deck is drawn by the deck card, never here; present for completeness.
  slides: Presentation,
  'class-starter': PenLine,
  'daily-pages': PenLine,
  step: NotebookPen,
  practice: PenLine,
};

/**
 * A page students hold, previewed as the page (Kevin, Dec 9: "even the
 * preview has to look good"): a white sheet on the desk, a name line, ruled
 * lines where they write, blanks as blanks, and a table with its grid.
 */
const HANDOUT_PAPER_CLASS = cn(
  'text-[15px] leading-relaxed text-[#2B2A27]',
  '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
  '[&_h1]:mb-2 [&_h1]:mt-6 [&_h1]:font-serif [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-[#1D1D1B]',
  '[&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#1D1D1B]',
  '[&_h3]:mb-1 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-[#1D1D1B]',
  '[&_h4]:mb-1 [&_h4]:mt-4 [&_h4]:text-sm [&_h4]:font-bold [&_h4]:uppercase [&_h4]:tracking-wide [&_h4]:text-[#5B574E]',
  '[&_p]:my-2',
  '[&_strong]:font-semibold [&_strong]:text-[#1D1D1B]',
  '[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:my-2 [&_li]:pl-1',
  '[&_hr]:my-6 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-dashed [&_hr]:border-[#D9D3C6]',
  '[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-[#BFB8A8] [&_blockquote]:pl-4 [&_blockquote]:italic',
  '[&_.hp-lines]:mb-3 [&_.hp-lines]:mt-1',
  '[&_.hp-line]:h-8 [&_.hp-line]:border-b [&_.hp-line]:border-[#CFC9BC]',
  '[&_.hp-blank]:mx-1 [&_.hp-blank]:inline-block [&_.hp-blank]:h-[1.1em] [&_.hp-blank]:w-28 [&_.hp-blank]:border-b [&_.hp-blank]:border-[#8F897C] [&_.hp-blank]:align-baseline',
  '[&_.md-table]:my-4 [&_.md-table]:overflow-x-auto',
  '[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm',
  '[&_th]:border [&_th]:border-[#CFC9BC] [&_th]:bg-[#F4F1EA] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-[#5B574E]',
  '[&_td]:border [&_td]:border-[#CFC9BC] [&_td]:px-3 [&_td]:py-2 [&_td]:align-top',
  // An empty cell is a place to write: room for a line or two.
  '[&_td:empty]:h-16'
);

function HandoutPaper({ content }: { content: string }) {
  return (
    <div
      data-testid="handout-paper"
      className="mx-auto max-w-[720px] rounded-[3px] bg-white px-6 py-6 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_10px_28px_-14px_rgba(0,0,0,0.22)] ring-1 ring-black/5 sm:px-10 sm:py-8"
    >
      <div aria-hidden className="mb-6 flex items-end gap-3 text-xs font-semibold uppercase tracking-wide text-[#8A857A]">
        <span>Name</span>
        <span className="h-4 flex-1 border-b border-[#BDB7AA]" />
        <span>Date</span>
        <span className="h-4 w-28 border-b border-[#BDB7AA]" />
      </div>
      <MarkdownContent content={handoutPreviewMarkdown(content)} codeAsText markdownClassName={HANDOUT_PAPER_CLASS} />
    </div>
  );
}

export function MaterialCard({
  material,
  added,
  onToggle,
  disabled,
}: {
  material: LessonMaterial;
  added: boolean;
  /** Absent while the reply is still unsaved and has no id to attach to. */
  onToggle: ((added: boolean) => void) | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Icon = KIND_ICON[material.kind];

  return (
    <div
      id={materialAnchor(material.key)}
      data-testid="material-card"
      data-material-kind={material.kind}
      // scroll-mt keeps the card clear of the sticky header when the plan
      // links to it; the ring is how it says "this is the one".
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-background target:ring-2 target:ring-primary/40"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.06] text-muted-foreground">
          <Icon size={15} />
        </span>
        <button
          type="button"
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          aria-expanded={open}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate text-sm font-semibold">{material.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {MATERIAL_KIND_LABELS[material.kind]}
            {material.audience === 'student' ? ' · for students' : ''}
          </p>
        </button>
        <ChevronDown
          size={15}
          aria-hidden
          className={cn(
            'shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180'
          )}
        />
        {onToggle ? (
          <Button
            type="button"
            size="sm"
            variant={added ? 'outline-primary' : 'default'}
            className="shrink-0"
            disabled={disabled}
            onClick={() => onToggle(!added)}
            // Brian's review (B3): the toggle removes, and says so before the click.
            title={added ? 'Click to remove from stack' : undefined}
            data-testid="material-toggle"
          >
            {added ? <Check size={14} /> : <Plus size={14} />}
            {added ? 'In your lesson' : 'Add to lesson'}
          </Button>
        ) : null}
      </div>
      {open ? (
        material.audience === 'student' ? (
          <div className="border-t bg-[#ECE7DC] px-3 py-5 sm:px-6 sm:py-7">
            <HandoutPaper content={material.content} />
          </div>
        ) : (
          <div className="border-t bg-foreground/[0.02] px-4 py-3">
            <MarkdownContent content={material.content} codeAsText />
          </div>
        )
      ) : null}
    </div>
  );
}
