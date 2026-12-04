import { useEffect } from 'react';
import { markInternalCopy } from '~/utils/internal-copy';

/**
 * Records that the most recent copy/cut happened inside YAWP.
 *
 * Mounted once by the root layout so the listeners are live on every page,
 * not just while a document editor is open. The root — not the /app layout
 * — because the document editor route (`app_.documents_.$id`) opts out of
 * that layout. Without that reach, a student who copies on the class page
 * or an assignment prompt and then pastes into an editor looks like an
 * external paste and gets a false alarm.
 */
export function useInternalCopyMarker() {
  useEffect(() => {
    // A per-instance closure rather than the shared function reference, so
    // that a nested mount/unmount removes only its own listener and can't
    // tear down the layout's.
    //
    // Read in the capture phase, before the editor handles the event: on a
    // cut, ProseMirror deletes the selection in its own handler, so a
    // bubble-phase read would find nothing. Inputs and textareas keep their
    // selection out of window.getSelection(), so read those directly.
    const recordSelection = () => markInternalCopy(readSelectedText());
    // Then, after the editor has filled the clipboard, prefer exactly what
    // it wrote, when the browser lets us read it back.
    const recordClipboard = (event: Event) => {
      const written = readClipboardText(event);
      if (written) markInternalCopy(written);
    };

    document.addEventListener('copy', recordSelection, true);
    document.addEventListener('cut', recordSelection, true);
    document.addEventListener('copy', recordClipboard);
    document.addEventListener('cut', recordClipboard);

    return () => {
      document.removeEventListener('copy', recordSelection, true);
      document.removeEventListener('cut', recordSelection, true);
      document.removeEventListener('copy', recordClipboard);
      document.removeEventListener('cut', recordClipboard);
      // Deliberately not clearing the flag — it's app-wide, not scoped to
      // this hook's lifetime.
    };
  }, []);
}

function readClipboardText(event: Event): string {
  try {
    return (event as ClipboardEvent).clipboardData?.getData('text/plain') ?? '';
  } catch {
    return '';
  }
}

function readSelectedText(): string {
  const active = document.activeElement;
  if (
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLInputElement &&
      ['text', 'search', 'url', 'email', 'tel', ''].includes(active.type))
  ) {
    try {
      const { selectionStart, selectionEnd, value } = active;
      if (
        selectionStart != null &&
        selectionEnd != null &&
        selectionEnd > selectionStart
      ) {
        return value.slice(selectionStart, selectionEnd);
      }
    } catch {
      // Some input types throw on selection access; fall through.
    }
  }
  return window.getSelection()?.toString() ?? '';
}
