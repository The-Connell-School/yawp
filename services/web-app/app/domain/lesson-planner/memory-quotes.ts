/**
 * Never quoted from memory (R24; fiction run, Nov 28). Yawp! checks quotations
 * only against a work it holds (a registered public-domain text, or the
 * teacher's own pages). For every other work, whatever a handout printed came
 * from the planner's memory: To Kill a Mockingbird's handout printed recalled
 * passages, one labeled "paraphrased from memory", and The Outsiders printed
 * about 180 recalled words with a sentence repeated.
 *
 * In a literature lesson whose work could not be checked, a passage printed
 * for students goes to the repair pass, which puts a labeled slot in its place
 * that says exactly where the passage runs, keeping it only for a work in the
 * public domain whose edition it names. What it cannot fix is a note for the
 * teacher to compare it with their copy.
 */
import { readLessonMaterials } from './lesson-material';
import { isProse, proseRuns } from './passage-in-hand';

export type MemoryProblem = { what: string; words: string; note: string };

const MIN_WORDS = 30;
const OWN_WRITING = /\b(?:model|sample|practice|mentor text|written for|yawp!? wrote)\b/i;
const words = (text: string) => (text.match(/[\p{L}’']+/gu) ?? []).length;

/** The passages a handout prints: quoted runs and plain paragraphs. */
function printed(content: string): string[] {
  const quoted = content
    .split(/\n[ \t]*\n/)
    .filter((block) => block.split('\n').every((line) => /^\s{0,3}>/.test(line)))
    .map((block) => block.replace(/^\s{0,3}>\s?/gm, '').trim());
  return [...quoted, ...proseRuns(content)].filter((text) => words(text) >= MIN_WORDS);
}

type MemoryOptions = { checked: boolean; literature: boolean; keep?: string[] };

const flat = (text: string) => text.replace(/^\s{0,3}>\s?/gm, '').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();

/**
 * A passage Yawp! checked against a text it holds (a companion poem, Nov 30:
 * "Richard Cory" was printed whole, checked, then emptied into a slot).
 */
function heldOnes(keep: string[] = []) {
  const lines = keep.map(flat).filter((line) => line.length >= 12);
  return (passage: string) => {
    const text = flat(passage);
    return lines.some((line) => text.includes(line) || line.includes(text.slice(0, 60)));
  };
}

export function printedFromMemory(reply: string, { checked, literature, keep }: MemoryOptions): MemoryProblem[] {
  if (checked || !literature) return [];
  const held = heldOnes(keep);
  const passages = readLessonMaterials(reply)
    .materials.filter((material) => !OWN_WRITING.test(material.title))
    .flatMap((material) => printed(material.content))
    .filter((passage) => !held(passage));
  if (!passages.length) return [];
  const first = passages[0]!.split('\n')[0]!.replace(/^["“]/, '');
  const anchor = first.slice(0, Math.min(first.length, 90));
  return [
    {
      what:
        `The handout prints ${passages.length === 1 ? 'a passage' : `${passages.length} passages`} of the work that Yawp! could not check against the book, so ${passages.length === 1 ? 'it was' : 'they were'} written from memory. ` +
        'A work still in copyright is never quoted from memory: replace each with a labeled slot that says exactly where it runs, by chapter and the moment it starts and ends ("[The passage: chapter 10, from where Atticus takes the rifle to the dog falling; print it from your copy.]"), and keep the questions about it. ' +
        'Keep a printed passage only if the work is in the public domain and the handout names the edition it is from.',
      words: anchor,
      note: `A passage on the handout was printed from memory and could not be checked: compare it with your copy, or print the pages instead.`,
    },
  ];
}

/** A handout's printed passages as the blocks they are written in: each passage's paragraphs, as in the reply. */
function printedBlocks(content: string): string[][] {
  const passages: string[][] = [];
  let run: string[] = [];
  const endRun = () => {
    if (run.length && words(run.join(' ')) >= 120) passages.push(run);
    run = [];
  };
  for (const block of content.split(/\n[ \t]*\n/)) {
    const lines = block.split('\n').filter((line) => line.trim());
    if (lines.length && lines.every((line) => /^\s{0,3}>/.test(line))) {
      endRun();
      if (words(block.replace(/^\s{0,3}>\s?/gm, '')) >= MIN_WORDS) passages.push([block]);
    } else if (isProse(block)) run.push(block);
    else if (!/^\s*(?:---|\*{3})\s*$/.test(block)) endRun();
  }
  endRun();
  return passages;
}

export const MEMORY_SLOT = '[The passage: print it here from your copy of the book.]';

/**
 * What the repair pass left, done in code (Their Eyes, N7d, Nov 28: the handout
 * kept a garbled pear-tree passage from memory). Each passage printed from
 * memory gives way to a labeled slot, and its questions stay. The teacher is
 * told the slot is there.
 */
export function withMemorySlots(reply: string, { checked, literature, keep }: MemoryOptions): { reply: string; slots: number } {
  if (!printedFromMemory(reply, { checked, literature, keep }).length) return { reply, slots: 0 };
  const held = heldOnes(keep);
  let out = reply;
  let slots = 0;
  for (const material of readLessonMaterials(reply).materials.filter((m) => !OWN_WRITING.test(m.title))) {
    const start = out.indexOf(material.content);
    if (start < 0) continue;
    let content = material.content;
    for (const passage of printedBlocks(material.content)) {
      if (held(passage.join('\n\n'))) continue;
      const first = content.indexOf(passage[0]!);
      if (first < 0) continue;
      content = content.slice(0, first) + MEMORY_SLOT + content.slice(first + passage[0]!.length);
      for (const block of passage.slice(1)) content = content.replace(new RegExp(`\\n[ \\t]*\\n${block.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), '');
      slots += 1;
    }
    out = out.slice(0, start) + content + out.slice(start + material.content.length);
  }
  return { reply: out, slots };
}
