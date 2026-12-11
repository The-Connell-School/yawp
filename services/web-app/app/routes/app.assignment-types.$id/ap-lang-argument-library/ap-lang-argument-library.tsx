import { FullPromptToggle } from '~/components/prompt-library/full-prompt-toggle';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion';
import {
  apLangArgumentPromptText,
  type ApLangArgumentPrompt,
} from '~/domain/ap-lang/argument-prompts';
import { RichText } from '../landing-copy/assignment-type-landing';
import {
  PromptLibraryExpandableTable,
  PromptLibraryTableRow,
} from '../assignment-type-prompt-library-table';

type Props = {
  prompts: readonly ApLangArgumentPrompt[];
  topNote?: string | null;
  onSelectPrompt: (input: { title: string; prompt: string }) => void;
  assignmentCreationLocked?: boolean;
};

/**
 * Exam-style prompts for AP Lang: Argument Essay. A row shows the idea and the
 * question; "Use prompt" opens the whole prompt in the Assignment Builder.
 */
export function ApLangArgumentLibrary({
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
          <div className="flex flex-col gap-3" data-testid="ap-lang-argument-library">
            <p className="m-0 text-xs text-muted-foreground">
              {prompts.length} prompts · Students argue from their own reading,
              studies, experience, and observation. No sources.
            </p>
            <PromptLibraryExpandableTable itemCount={prompts.length}>
              {(visibleCount) =>
                prompts.slice(0, visibleCount).map((prompt, index) => (
                  <PromptLibraryTableRow
                    key={prompt.id}
                    isFirst={index === 0}
                    assignmentCreationLocked={assignmentCreationLocked}
                    onSelect={() => {
                      if (assignmentCreationLocked) return;
                      onSelectPrompt({
                        title: prompt.title,
                        prompt: apLangArgumentPromptText(prompt),
                      });
                    }}
                    primary={
                      <div className="flex flex-col gap-1.5">
                        <span className="font-semibold">{prompt.title}</span>
                        <span className="text-muted-foreground">{prompt.context}</span>
                        <span>{prompt.task}</span>
                        <FullPromptToggle text={apLangArgumentPromptText(prompt)} />
                      </div>
                    }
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
