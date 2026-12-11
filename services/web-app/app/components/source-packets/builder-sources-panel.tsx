import type { CSSProperties } from 'react';
import { SourcePacketColumn } from '~/components/source-packets/source-packet-column';
import type { SourcePacket } from '~/domain/source-packets/source-packet';

/**
 * The sources a teacher picked from the library, shown in the assignment
 * builder beside the form (Brian, Dec 11: "View the sources your students
 * will see."). The same column students get, so what the teacher reads here
 * is exactly what the class reads. A one-source packet (Rhetorical Analysis)
 * is "the passage".
 */
export function builderSourcesPanelLabel(packet: SourcePacket) {
  return packet.sources.length === 1
    ? 'View the passage your students will see.'
    : 'View the sources your students will see.';
}

/** Brian, Dec 11: tell the teacher where students will see them. */
export function builderSourcesPanelNote(packet: SourcePacket) {
  return packet.sources.length === 1
    ? "It will appear to the right of students' documents."
    : "These will appear to the right of students' documents.";
}

export function BuilderSourcesPanel({
  packet,
  offsetTop,
}: {
  packet: SourcePacket;
  /** Lines the panel up with the Prompt field on wide screens. */
  offsetTop?: number;
}) {
  return (
    <section
      className="abv3-sources-panel"
      style={
        offsetTop
          ? ({ '--abv3-sources-offset': `${offsetTop}px` } as CSSProperties)
          : undefined
      }
      data-testid="builder-sources-panel"
      aria-label={builderSourcesPanelLabel(packet)}
    >
      <p className="abv3-field-label">
        {builderSourcesPanelLabel(packet)}{' '}
        <span className="abv3-field-label-muted">
          {builderSourcesPanelNote(packet)}
        </span>
      </p>
      <div className="abv3-sources-panel-box">
        <SourcePacketColumn
          packet={packet}
          storageKey={`builder-preview:${packet.libraryEntryId}`}
          collapsible={false}
          className="!w-full border-l-0"
        />
      </div>
    </section>
  );
}
