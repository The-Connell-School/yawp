import { AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND } from '~/domain/assignment-types/ap-lang-synthesis-assignment-type';
import { AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND } from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { AP_LANG_RHETORICAL_ANALYSIS_PACKETS } from './ap-lang-rhetorical-analysis/packets';
import { AP_LANG_SYNTHESIS_PACKETS } from './ap-lang-synthesis/packets';
import type { SourcePacket } from './source-packet';

/**
 * The packets a teacher can pick, by assignment type kind. Yawp! writes and
 * controls every packet; teachers do not upload sources (Brian, Dec 10).
 */
export const SOURCE_PACKET_LIBRARIES: Record<string, readonly SourcePacket[]> =
  {
    [AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND]: AP_LANG_SYNTHESIS_PACKETS,
    [AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND]:
      AP_LANG_RHETORICAL_ANALYSIS_PACKETS,
  };

export function sourcePacketLibraryForKind(
  kind: string | null | undefined,
  libraries: Record<string, readonly SourcePacket[]> = SOURCE_PACKET_LIBRARIES
): readonly SourcePacket[] {
  if (!kind) return [];
  return libraries[kind] ?? [];
}

export function findSourcePacketLibraryEntry(
  kind: string | null | undefined,
  entryId: string,
  libraries: Record<string, readonly SourcePacket[]> = SOURCE_PACKET_LIBRARIES
): SourcePacket | null {
  return (
    sourcePacketLibraryForKind(kind, libraries).find(
      (packet) => packet.libraryEntryId === entryId
    ) ?? null
  );
}

export type SourcePacketResolution =
  | { kind: 'none' }
  | { kind: 'packet'; packet: SourcePacket }
  | { kind: 'error'; message: string };

/**
 * What a new assignment stores. With the flag off, a posted packet id is
 * ignored so the assignment is created exactly as it was before this existed.
 */
export function resolveSourcePacketForNewAssignment({
  entryId,
  assignmentTypeKind,
  enabled,
  libraries = SOURCE_PACKET_LIBRARIES,
}: {
  entryId: string | null | undefined;
  assignmentTypeKind: string | null | undefined;
  enabled: boolean;
  libraries?: Record<string, readonly SourcePacket[]>;
}): SourcePacketResolution {
  const id = entryId?.trim();
  if (!id || !enabled) return { kind: 'none' };
  const packet = findSourcePacketLibraryEntry(assignmentTypeKind, id, libraries);
  if (!packet) {
    return {
      kind: 'error',
      message: 'That source packet is not available for this assignment type.',
    };
  }
  return { kind: 'packet', packet: structuredClone(packet) };
}
