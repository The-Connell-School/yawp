/**
 * The handout in the chat, as the page it prints as (Kevin, Dec 9: "the
 * handout preview has got to be better than that... even the preview has to
 * look good").
 *
 * The planner leaves room to write as lines holding only `&nbsp;`, and a blank
 * in a sentence as `[__________]`. The PDF draws those as ruled lines and
 * blanks; the preview showed them raw, as tall gaps and bracketed
 * underscores. Here they become the same lines and blanks, as HTML the
 * preview styles. Everything else is left as written.
 */

const MAX_LINES = 12;
// A line that is only room to write: a non-breaking space, or a long run of
// underscores (a short `___` is a rule, and stays one).
const ROOM_LINE = /^[ \t]*(?:(?:&nbsp;| )[ \t ]*|_{8,}[ \t]*)$/;
const INLINE_BLANK = /\\?\[\s*_{3,}\s*\\?\]|(?<![\w*])_{3,}(?![\w*])/g;
const FENCE = /^\s*(```|~~~)/;

function lines(count: number): string {
  const n = Math.min(MAX_LINES, count);
  return `<div class="hp-lines" data-lines="${n}">${'<div class="hp-line"></div>'.repeat(n)}</div>`;
}

export function handoutPreviewMarkdown(markdown: string): string {
  const source = markdown.split('\n');
  const out: string[] = [];
  let inFence = false;
  // Room-to-write lines in a row; blank lines between them do not end the run.
  let room = 0;

  const flush = () => {
    if (!room) return;
    if (out.length && out[out.length - 1]!.trim()) out.push('');
    out.push(lines(room), '');
    room = 0;
  };

  for (const line of source) {
    if (FENCE.test(line)) {
      flush();
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    if (ROOM_LINE.test(line)) {
      room += 1;
      continue;
    }
    if (room && !line.trim()) continue;
    flush();
    out.push(line.replace(INLINE_BLANK, '<span class="hp-blank" aria-label="blank"></span>'));
  }
  flush();
  // No trailing blank the source did not have.
  while (out.length > 1 && !out[out.length - 1]!.trim() && source[source.length - 1]!.trim()) out.pop();
  return out.join('\n');
}
