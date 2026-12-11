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

export function BuilderSourcesPanel({ packet }: { packet: SourcePacket }) {
  return (
    <section
      className="abv3-sources-panel"
      data-testid="builder-sources-panel"
      aria-label={builderSourcesPanelLabel(packet)}
    >
      <p className="abv3-field-label">{builderSourcesPanelLabel(packet)}</p>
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
