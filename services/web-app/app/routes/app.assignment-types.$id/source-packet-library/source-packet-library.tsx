import { FullPromptToggle } from '~/components/prompt-library/full-prompt-toggle';
import { useState } from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion';
import {
  sourcePacketAssignmentPrompt,
  type SourcePacket,
} from '~/domain/source-packets/source-packet';
import { RichText } from '../landing-copy/assignment-type-landing';
import {
  PromptLibraryExpandableTable,
  PromptLibraryTableRow,
} from '../assignment-type-prompt-library-table';

type Props = {
  packets: readonly SourcePacket[];
  topNote?: string | null;
  onSelectPacket: (packet: SourcePacket) => void;
  assignmentCreationLocked?: boolean;
};

/**
 * Source packets for a type that has sources (AP Lang Synthesis first). A row
 * shows the topic; "Show sources" lists the sources in place, and "Use prompt"
 * opens the Assignment Builder with the packet attached. Teachers don't upload
 * sources: we keep the library.
 */
export function SourcePacketLibrary({
  packets,
  topNote,
  onSelectPacket,
  assignmentCreationLocked = false,
}: Props) {
  // Rhetorical Analysis: every packet is one passage (Dec 10).
  const passages = packets.length > 0 && packets.every((p) => p.sources.length === 1);
  return (
    <Accordion type="single" collapsible defaultValue="library">
      <AccordionItem value="library">
        <AccordionTrigger className="py-2 text-base">
          {passages ? 'Passage Library' : 'Source Packet Library'}
        </AccordionTrigger>
        <AccordionContent>
          {topNote ? (
            <p
              className="mb-4 mt-2 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground"
              data-testid="prompt-library-note"
            >
              <RichText text={topNote} />
            </p>
          ) : null}
          <div className="flex flex-col gap-3" data-testid="source-packet-library">
            <p className="m-0 text-xs text-muted-foreground">
              {passages
                ? `${packets.length} ${packets.length === 1 ? 'passage' : 'passages'} · Students read the passage in a column beside their essay.`
                : `${packets.length} ${packets.length === 1 ? 'packet' : 'packets'} · Students read the sources in a column beside their essay.`}
            </p>
            <PromptLibraryExpandableTable itemCount={packets.length}>
              {(visibleCount) =>
                packets.slice(0, visibleCount).map((packet, index) => (
                  <PromptLibraryTableRow
                    key={packet.libraryEntryId}
                    isFirst={index === 0}
                    assignmentCreationLocked={assignmentCreationLocked}
                    onSelect={() => {
                      if (assignmentCreationLocked) return;
                      onSelectPacket(packet);
                    }}
                    primary={<SourcePacketSummary packet={packet} />}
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

function SourcePacketSummary({ packet }: { packet: SourcePacket }) {
  const [open, setOpen] = useState(false);
  const count = packet.sources.length;
  if (count === 1) {
    const [passage] = packet.sources;
    const words = passage.body.split(/\s+/).filter(Boolean).length;
    return (
      <div className="flex flex-col gap-1.5">
        <span className="font-semibold">{packet.title}</span>
        <span className="text-muted-foreground">{packet.introduction}</span>
        <span className="text-xs text-muted-foreground">
          Passage: {passage.title} ({words} words)
        </span>
        <FullPromptToggle text={sourcePacketAssignmentPrompt(packet)} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-semibold">{packet.title}</span>
      <span className="text-muted-foreground">{packet.introduction}</span>
      <span className="text-xs text-muted-foreground">
        {count} {count === 1 ? 'source' : 'sources'}
      </span>
      {open ? (
        <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
          {packet.sources.map((source) => (
            <li key={source.key}>
              <span className="font-medium">Source {source.label}:</span> {source.title}
              {source.mediaType === 'image' ? ' (image)' : ''}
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
        {open ? 'Hide sources' : 'Show sources'}
      </button>
      <FullPromptToggle text={sourcePacketAssignmentPrompt(packet)} />
    </div>
  );
}
