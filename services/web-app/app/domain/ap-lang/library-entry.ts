import type { SourcePacket } from '~/domain/source-packets/source-packet';
import { sourcePacketAssignmentPrompt } from '~/domain/source-packets/source-packet';
import { apLangArgumentPromptText, type ApLangArgumentPrompt } from './argument-prompts';

/**
 * The AP Lang homepage sends a teacher to a type page with `?libraryEntry=<id>`,
 * which opens the creation sheet on that packet or prompt, the same as "Use
 * prompt" on the type page itself.
 */
export const LIBRARY_ENTRY_PARAM = 'libraryEntry';

export type LibraryEntrySelection = {
  title: string;
  prompt: string;
  sourcePacketEntryId?: string;
};

export function libraryEntrySelection(
  entryId: string | null | undefined,
  libraries: {
    packets?: readonly SourcePacket[] | null;
    argumentPrompts?: readonly ApLangArgumentPrompt[] | null;
  }
): LibraryEntrySelection | null {
  const id = entryId?.trim();
  if (!id) return null;
  const packet = libraries.packets?.find((p) => p.libraryEntryId === id);
  if (packet) {
    return {
      title: packet.title,
      prompt: sourcePacketAssignmentPrompt(packet),
      sourcePacketEntryId: packet.libraryEntryId,
    };
  }
  const argument = libraries.argumentPrompts?.find((p) => p.id === id);
  if (argument) {
    return { title: argument.title, prompt: apLangArgumentPromptText(argument) };
  }
  return null;
}

export function libraryEntryHref(assignmentTypeId: string, entryId: string): string {
  const params = new URLSearchParams({ [LIBRARY_ENTRY_PARAM]: entryId });
  return `/app/assignment-types/${encodeURIComponent(assignmentTypeId)}?${params}`;
}
