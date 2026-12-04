// App-wide (not per-document, not per-tab) provenance record: "what the
// most recent copy/cut anywhere in YAWP put on the clipboard." Lives in
// localStorage so it's visible across tabs of the same browser profile.
//
// The rule, per Bryant: anything copied or cut from inside the app and
// pasted back into the app is never an alert — regardless of which
// document, which tab, or how much time passed. Only content that arrived
// from outside the app should raise one. A global, non-expiring,
// cross-tab record is the simplest way to express that rule directly,
// rather than the narrower "same document, same tab, within 5s" proxy
// this used to check.
//
// The listeners that write this record are registered once by the root
// layout (see useInternalCopyMarker), not by the document editor, so a
// copy made on any page in the app — class detail, an assignment prompt,
// writing lessons — is recognized when the student later pastes into an
// editor.
//
// What is stored is a hash of the copied text, never the text itself. That
// lets a student paste the same in-app passage into several places without
// the second paste looking external, and keeps the record small.
//
// Only a paste whose text matches the last in-app copy is suppressed.
// An earlier version also suppressed one paste after ANY in-app copy that
// didn't match (or couldn't be read). Copying a class code or a few words
// in the editor then silently hid the next real outside paste, so a whole
// essay pasted from an AI chat raised no alert (Dec 2026). What this still
// can't catch: a copy in one browser profile/device and a paste in another
// looks external, and a browser that rewrites the copied text beyond
// whitespace can turn an in-app round trip into an alert.
export const APP_INTERNAL_COPY_KEY = 'yawp-internal-clipboard-copy';

// Written when a copy happened but the copied text could not be read. It
// matches no paste. Older stored values (a bare boolean) behave the same.
const UNREADABLE_COPY = '*';
const HASH_PREFIX = 'h:';

/**
 * Whitespace is normalized away before hashing: the DOM selection string
 * and what the browser actually places on the clipboard often differ in
 * line breaks and trailing spaces, and that difference must not read as
 * "this came from somewhere else".
 */
function fingerprint(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();

  // FNV-1a, 32-bit. Not a security boundary — just a compact, stable key.
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return `${HASH_PREFIX}${(hash >>> 0).toString(36)}:${normalized.length}`;
}

export function markInternalCopy(copiedText?: string | null) {
  const text = copiedText?.trim() ?? '';
  localStorage.setItem(
    APP_INTERNAL_COPY_KEY,
    text ? fingerprint(text) : UNREADABLE_COPY
  );
}

/**
 * True when this paste should be treated as a same-app round trip: its text
 * matches the last in-app copy. The record is left in place either way, so
 * the same passage can be pasted repeatedly, and an outside paste in between
 * doesn't erase it.
 */
export function wasCopiedInsideApp(pastedText: string): boolean {
  const stored = localStorage.getItem(APP_INTERNAL_COPY_KEY);
  if (!stored || !stored.startsWith(HASH_PREFIX)) return false;
  return stored === fingerprint(pastedText);
}
