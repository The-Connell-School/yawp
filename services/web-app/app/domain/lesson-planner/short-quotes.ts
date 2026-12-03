/**
 * Short quotations, checked for word form (B8). The quotation check reads
 * quotations of six words or more, so a short one is never checked, and Nick's
 * "reserve all judgments" went to students as "reserves all judgments", and the
 * valley of ashes' "shrink away" as "shrinks away" (Gatsby from the teacher's
 * pages, Nov 30). A quotation of two to five words that is not in the text as
 * written, but is with only its words' endings changed, is set to the text's
 * words. Anything else is left: a short quotation that matches nothing may be
 * a paraphrase, and changing it would do harm.
 */
const QUOTE = /([“"])([^“”"\n]{6,80})([”"])/g;

const words = (text: string) => text.match(/[\p{L}’']+/gu) ?? [];
const stem = (word: string) => word.toLowerCase().replace(/[’']s$/, '').replace(/(?:ies|ied)$/, 'y').replace(/(?:es|ed|ing|s|d)$/, '');
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text's own words for a short quotation that differs only in its words' endings; null when none, or more than one. */
export function textFormOf(quote: string, source: string): string | null {
  const parts = words(quote);
  if (parts.length < 2 || parts.length > 5) return null;
  const flat = source.replace(/\s+/g, ' ');
  if (flat.toLowerCase().includes(quote.toLowerCase().replace(/\s+/g, ' '))) return null;
  const pattern = new RegExp(`\\b${parts.map((word) => `${escape(stem(word).slice(0, Math.max(3, stem(word).length)))}[\\p{L}’']{0,4}`).join('[^\\p{L}’\']+')}\\b`, 'giu');
  const found = new Set([...flat.matchAll(pattern)].map((match) => match[0]));
  if (found.size !== 1) return null;
  const form = [...found][0]!;
  // Each word the same but for its ending, never another word.
  const theirs = words(form);
  if (theirs.length !== parts.length || theirs.some((word, i) => stem(word) !== stem(parts[i]!) && !word.toLowerCase().startsWith(stem(parts[i]!)))) return null;
  return form === quote ? null : form;
}

/** The reply with each short quotation set to the text's words, and how many were: in prose and blocks, and inside the deck's strings. */
export function withShortQuotesInTextForm(reply: string, source: string | null): { reply: string; fixed: number } {
  if (!source) return { reply, fixed: 0 };
  let fixed = 0;
  const inText = (text: string) =>
    text.replace(QUOTE, (whole, open: string, quote: string, close: string) => {
      const form = textFormOf(quote, source);
      if (!form) return whole;
      fixed += 1;
      return `${open}${form}${close}`;
    });
  const walk = (value: unknown): unknown =>
    typeof value === 'string' ? inText(value) : Array.isArray(value) ? value.map(walk) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, v]) => [key, walk(v)])) : value;
  const out = reply
    .split(/(```[a-z-]*\n[\s\S]*?```)/)
    .map((part) => {
      const deck = /^```yawp-slides\n([\s\S]*?)```$/.exec(part);
      if (deck) {
        try {
          const before = fixed;
          const walked = walk(JSON.parse(deck[1]!));
          return fixed === before ? part : `\`\`\`yawp-slides\n${JSON.stringify(walked, null, 2)}\n\`\`\``;
        } catch {
          return part;
        }
      }
      // Other blocks are text students or teachers read; a unit map's JSON is left.
      return /^```yawp-unit/.test(part) ? part : inText(part);
    })
    .join('');
  return { reply: out, fixed };
}
