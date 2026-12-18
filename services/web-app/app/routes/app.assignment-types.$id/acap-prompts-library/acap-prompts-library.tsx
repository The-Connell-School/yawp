import { useState } from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion';
import { RichText } from '../landing-copy/assignment-type-landing';
import {
  PromptLibraryExpandableTable,
  PromptLibraryFilterPill,
  PromptLibraryTableRow,
} from '../assignment-type-prompt-library-table';
import { acapWritingTask, type AcapPrompt } from './data';

type Props = {
  prompts: AcapPrompt[];
  topNote?: string | null;
  onSelectPrompt: (input: { title: string; prompt: string }) => void;
  assignmentCreationLocked?: boolean;
};

/**
 * Ready ACAP prompts for an ACAP TDW type page. A row shows the title, grade,
 * and writing task; "Show passage" opens the whole prompt in place, and "Use
 * prompt" puts it, passage and all, in the Assignment Builder's prompt box.
 */
export function AcapPromptsLibrary({
  prompts,
  topNote,
  onSelectPrompt,
  assignmentCreationLocked = false,
}: Props) {
  const grades = [...new Set(prompts.map((p) => p.grade))].sort();
  const [grade, setGrade] = useState<number | null>(null);
  const visible = grade == null ? prompts : prompts.filter((p) => p.grade === grade);
  return (
    <Accordion type="single" collapsible defaultValue="library">
      <AccordionItem value="library">
        <AccordionTrigger className="py-2 text-base">Prompt Library</AccordionTrigger>
        <AccordionContent>
          {topNote ? (
            <p
              className="mb-4 mt-2 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground"
              data-testid="prompt-library-note"
            >
              <RichText text={topNote} />
            </p>
          ) : null}
          <div className="flex flex-col gap-3" data-testid="acap-prompt-library">
            <p className="m-0 text-xs text-muted-foreground">
              {prompts.length} prompts · Every passage was written for Yawp! for ACAP
              practice. The passage goes in the prompt, so students read it beside their
              essay.
            </p>
            {grades.length > 1 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by grade">
                <PromptLibraryFilterPill pressed={grade == null} onClick={() => setGrade(null)}>
                  All grades
                </PromptLibraryFilterPill>
                {grades.map((g) => (
                  <PromptLibraryFilterPill key={g} pressed={grade === g} onClick={() => setGrade(g)}>
                    Grade {g}
                  </PromptLibraryFilterPill>
                ))}
              </div>
            ) : null}
            <PromptLibraryExpandableTable itemCount={visible.length}>
              {(visibleCount) =>
                visible.slice(0, visibleCount).map((prompt, index) => (
                  <PromptLibraryTableRow
                    key={prompt.id}
                    isFirst={index === 0}
                    assignmentCreationLocked={assignmentCreationLocked}
                    onSelect={() =>
                      onSelectPrompt({ title: prompt.title, prompt: prompt.prompt })
                    }
                    primary={<AcapPromptSummary prompt={prompt} />}
                  />
                ))
              }
            </PromptLibraryExpandableTable>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function AcapPromptSummary({ prompt }: { prompt: AcapPrompt }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5" data-testid={`acap-prompt-${prompt.id}`}>
      <span className="font-semibold">
        {prompt.title}{' '}
        <span className="font-normal text-muted-foreground">· Grade {prompt.grade}</span>
      </span>
      <span className="text-muted-foreground">{acapWritingTask(prompt)}</span>
      {open ? (
        <div className="mt-1 whitespace-pre-wrap rounded-md border bg-background p-3 text-[13px] leading-relaxed">
          {prompt.prompt}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="self-start text-xs font-medium text-link hover:text-link-hover hover:underline"
      >
        {open ? 'Hide passage' : 'Show passage'}
      </button>
    </div>
  );
}
