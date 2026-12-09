// The ACAP prompt library on each ACAP TDW assignment type's page: ready-made
// practice tasks for grades 6 to 8, each a task in the state's wording plus a
// passage, and the state's own sample prompts and rubrics for reference.
// "Use this prompt" opens the creation sheet with the task and passage filled
// in, so the Tutor and the Grading Assistant can both read the passage.

import { useState } from 'react';
import { PreviewAssignmentCreationControl } from '~/components/free-tier/preview-assignment-creation-control';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion';

export type AcapTdwLibraryView = {
  modeLabel: string;
  entries: Array<{
    id: string;
    grade: number;
    title: string;
    task: string;
    passages: { title: string; text: string }[];
    modeledOn: string;
    prompt: string;
  }>;
  stateSamples: Array<{
    grade: number;
    prompt: string;
    passages: string;
    source: { label: string; url: string };
  }>;
  rubricSources: { label: string; url: string }[];
};

const GRADES = [6, 7, 8] as const;

export function AcapTdwPromptLibrary({
  library,
  assignmentCreationLocked = false,
  onSelectEntry,
}: {
  library: AcapTdwLibraryView;
  assignmentCreationLocked?: boolean;
  onSelectEntry: (entry: { title: string; prompt: string }) => void;
}) {
  const [grade, setGrade] = useState<number | null>(null);
  const visible = library.entries.filter(
    (entry) => grade === null || entry.grade === grade
  );

  return (
    <section aria-labelledby="acap-library-heading" data-testid="acap-tdw-library">
      <h2 id="acap-library-heading" className="text-xl font-semibold">
        ACAP prompt library
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        Ready-to-assign {library.modeLabel} practice in the ACAP&apos;s own
        wording. Each task comes with its passage, which goes into the prompt so
        the Tutor and the Grading Assistant can read it. Passages are written
        for Yawp! and are a little shorter than the real test&apos;s.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by grade">
        <GradePill pressed={grade === null} onClick={() => setGrade(null)}>
          All grades
        </GradePill>
        {GRADES.map((value) => (
          <GradePill
            key={value}
            pressed={grade === value}
            onClick={() => setGrade(value)}
          >
            Grade {value}
          </GradePill>
        ))}
      </div>

      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {visible.map((entry) => {
          const button = (
            <Button
              type="button"
              size="sm"
              disabled={assignmentCreationLocked}
              onClick={() =>
                onSelectEntry({
                  title: `${entry.title} (ACAP practice)`,
                  prompt: entry.prompt,
                })
              }
            >
              Use this prompt
            </Button>
          );
          return (
            <li
              key={entry.id}
              className="flex flex-col gap-3 rounded-lg border bg-card p-4"
              data-testid="acap-tdw-library-entry"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-medium leading-snug">{entry.title}</h3>
                <Badge variant="secondary" className="shrink-0">
                  Grade {entry.grade}
                </Badge>
              </div>
              <p className="text-sm">{entry.task}</p>
              <Accordion type="single" collapsible>
                <AccordionItem value="passage" className="border-b-0">
                  <AccordionTrigger className="py-1 text-sm text-muted-foreground">
                    Read the passage{entry.passages.length > 1 ? 's' : ''}
                  </AccordionTrigger>
                  <AccordionContent>
                    {entry.passages.map((passage) => (
                      <div key={passage.title} className="mb-3">
                        <p className="text-sm font-medium">{passage.title}</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                          {passage.text}
                        </p>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Modeled on: {entry.modeledOn}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
              <div>
                {assignmentCreationLocked ? (
                  <PreviewAssignmentCreationControl>{button}</PreviewAssignmentCreationControl>
                ) : (
                  button
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Accordion type="single" collapsible className="mt-6">
        <AccordionItem value="state">
          <AccordionTrigger className="text-sm">
            The state&apos;s own samples and rubric
          </AccordionTrigger>
          <AccordionContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              ALSDE has released one sample TDW per grade. The passages behind
              them are not public, so they can&apos;t be assigned here, but the
              practice tasks above follow their wording.
            </p>
            <ul className="space-y-3">
              {library.stateSamples.map((sample) => (
                <li key={sample.source.url}>
                  <p className="font-medium">Grade {sample.grade}</p>
                  <p>&ldquo;{sample.prompt}&rdquo;</p>
                  <p className="text-muted-foreground">
                    {sample.passages}{' '}
                    <a
                      className="underline"
                      href={sample.source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {sample.source.label}
                    </a>
                  </p>
                </li>
              ))}
            </ul>
            <div>
              <p className="font-medium">Scoring rubrics (ALSDE)</p>
              <ul className="list-disc pl-5">
                {library.rubricSources.map((source) => (
                  <li key={source.url}>
                    <a
                      className="underline"
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}

function GradePill({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={
        pressed
          ? 'h-[30px] rounded-full border border-foreground bg-muted px-3 text-[13px]'
          : 'h-[30px] rounded-full border border-border bg-card px-3 text-[13px] hover:bg-muted/50'
      }
    >
      {children}
    </button>
  );
}
