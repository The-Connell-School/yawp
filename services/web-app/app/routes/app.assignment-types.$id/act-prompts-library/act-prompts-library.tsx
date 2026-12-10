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
  PromptLibraryTableRow,
} from '../assignment-type-prompt-library-table';
import { ACT_OFFICIAL_SAMPLE_URL, actPromptText, type ActPrompt } from './data';

type Props = {
  prompts: ActPrompt[];
  topNote?: string | null;
  onSelectPrompt: (input: { title: string; prompt: string }) => void;
  assignmentCreationLocked?: boolean;
};

const PERSPECTIVE_LABELS = ['One', 'Two', 'Three'] as const;

/**
 * Original ACT-format prompts for the ACT Writing Section page. A row shows
 * the issue; "Show perspectives" opens the three perspectives in place, and
 * "Use prompt" opens the whole prompt in the Assignment Builder.
 */
export function ActPromptsLibrary({
  prompts,
  topNote,
  onSelectPrompt,
  assignmentCreationLocked = false,
}: Props) {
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
          <div className="flex flex-col gap-3">
            <p className="m-0 text-xs text-muted-foreground">
              {prompts.length} prompts · For ACT&rsquo;s own sample prompt and
              scored essays, see{' '}
              <a
                href={ACT_OFFICIAL_SAMPLE_URL}
                target="_blank"
                rel="noreferrer"
                className="text-link underline-offset-2 hover:text-link-hover hover:underline"
              >
                ACT&rsquo;s sample essays
              </a>
              .
            </p>
            <PromptLibraryExpandableTable itemCount={prompts.length}>
              {(visibleCount) =>
                prompts.slice(0, visibleCount).map((prompt, index) => (
                  <PromptLibraryTableRow
                    key={prompt.id}
                    isFirst={index === 0}
                    assignmentCreationLocked={assignmentCreationLocked}
                    onSelect={() =>
                      onSelectPrompt({
                        title: prompt.title,
                        prompt: actPromptText(prompt),
                      })
                    }
                    primary={<ActPromptSummary prompt={prompt} />}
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

function ActPromptSummary({ prompt }: { prompt: ActPrompt }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-semibold">{prompt.title}</span>
      <span className="text-muted-foreground">{prompt.issue}</span>
      {open ? (
        <ul className="m-0 mt-1 flex list-none flex-col gap-1.5 p-0">
          {prompt.perspectives.map((text, index) => (
            <li key={index}>
              <span className="font-medium">
                Perspective {PERSPECTIVE_LABELS[index]}:
              </span>{' '}
              {text}
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="self-start text-xs font-medium text-link hover:text-link-hover hover:underline"
      >
        {open ? 'Hide perspectives' : 'Show perspectives'}
      </button>
    </div>
  );
}
