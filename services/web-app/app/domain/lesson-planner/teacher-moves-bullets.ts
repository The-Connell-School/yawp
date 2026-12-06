/**
 * A step's teacher moves as bullets (Kevin, Dec 6: "Bullet teacher moves").
 *
 * The planner writes the moves as paragraphs, and a teacher glancing at the
 * page mid-lesson reads a paragraph as something to get through. Here each
 * sentence of plain prose becomes its own bullet; a labelled line ("**Quick
 * check (3 min):** …") becomes one bullet, label first. What already has a
 * shape keeps it: lists, bold subheadings, a lead-in to a list, quotes,
 * tables and code.
 */

const LIST = /^\s*(?:[-*+]|\d{1,2}[.)])\s+/;
const SHAPED = /^\s*(?:>|\||```|#{1,6}\s|<)/;
/** A bold line on its own: "**Who wrote it and when**". */
const SUBHEADING = /^\s*\*\*[^*\n]+\*\*\s*:?\s*$/;
/** A bold label with text after it: "**Quick check (3 min):** …". */
const LABELLED = /^\s*\*\*[^*\n]+\*\*\s*\S/;
/** Abbreviations a sentence does not end on. */
const ABBREVIATION = /\b(?:pp?|Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|ch|vol|no|approx|min)\.$/i;

function sentences(paragraph: string): string[] {
  const parts = paragraph.split(/(?<=[.!?…]["”’)]?)\s+(?=["“(]?[A-Z0-9*_])/);
  const merged: string[] = [];
  for (const part of parts) {
    const previous = merged.at(-1);
    if (previous && ABBREVIATION.test(previous)) merged[merged.length - 1] = `${previous} ${part}`;
    else merged.push(part);
  }
  return merged.map((part) => part.trim()).filter(Boolean);
}

export function bulletTeacherMoves(moves: string): string {
  const paragraphs = moves.split(/\n{2,}/);
  const out: string[] = [];
  paragraphs.forEach((paragraph, index) => {
    const text = paragraph.trim();
    const next = paragraphs[index + 1]?.trim() ?? '';
    if (
      !text ||
      LIST.test(text) ||
      SHAPED.test(text) ||
      SUBHEADING.test(text) ||
      // "A few options for how to run it:" introduces the list below it.
      (/:\s*$/.test(text) && LIST.test(next))
    ) {
      out.push(paragraph);
      return;
    }
    const flat = text.replace(/\s*\n\s*/g, ' ');
    const bullets = LABELLED.test(flat) ? [flat] : sentences(flat);
    const block = bullets.map((line) => `- ${line}`).join('\n');
    // Bullets from neighbouring paragraphs read as one list.
    const previous = out.at(-1);
    if (previous !== undefined && previous.startsWith('- ') && previous.split('\n').every((line) => line.startsWith('- '))) {
      out[out.length - 1] = `${previous}\n${block}`;
    } else out.push(block);
  });
  return out.join('\n\n');
}
