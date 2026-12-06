/**
 * A care note, set apart from the lesson (Kevin, Dec 6: "I actually don't
 * mind this care note... make the part that teachers are supposed to say
 * bolded and italicized").
 *
 * The planner writes the note as one long paragraph, with the words the
 * teacher says to the class somewhere in the middle of it. Here it becomes a
 * callout: its label, what the teacher should know, and what they say aloud on
 * a line of its own in bold italics, so it can be read straight off the page.
 */

const CARE_NOTE = /^\s*\*\*Care note\b/i;
/** A quotation long enough to be something said, not a title. */
const SPEECH = /(["“])([^"“”\n]{20,})(["”])/g;
const LABEL = /^\s*(\*\*[^*]+\*\*)\s*/;

function asCallout(paragraph: string): string {
  const text = paragraph.replace(/\s*\n\s*/g, ' ').trim();
  const label = LABEL.exec(text);
  const blocks: string[] = [];
  let rest = text;
  if (label) {
    blocks.push(label[1]!);
    rest = text.slice(label[0].length);
  }
  let last = 0;
  for (const match of rest.matchAll(SPEECH)) {
    const before = rest.slice(last, match.index).trim();
    if (before) blocks.push(before);
    const said = `${match[1]}${match[2]!.replace(/\*/g, '').trim()}${match[3]}`;
    blocks.push(`***${said}***`);
    last = match.index! + match[0].length;
  }
  const after = rest.slice(last).trim();
  if (after) blocks.push(after);
  return blocks.map((block) => `> ${block}`).join('\n>\n');
}

/** The reply with each care note paragraph made a callout; the rest as it was. */
export function formatCareNote(markdown: string): string {
  if (!/\*\*Care note\b/i.test(markdown)) return markdown;
  let inFence = false;
  return markdown
    .split(/(\n{2,})/)
    .map((chunk) => {
      // Fences open and close across chunks; a care note inside one is code.
      const fences = (chunk.match(/^\s*```/gm) ?? []).length;
      const wasInFence = inFence;
      if (fences % 2 === 1) inFence = !inFence;
      if (wasInFence || fences || !CARE_NOTE.test(chunk)) return chunk;
      return asCallout(chunk);
    })
    .join('');
}
