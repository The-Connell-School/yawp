/**
 * Famous lines that lessons put in the wrong place (F1). Gatsby's "I am one of
 * the few honest people that I have ever known" closes chapter 3, and lesson
 * after lesson on chapter 1 has taught it as the opening's (Nov 22, Nov 29,
 * Nov 30). The quotation check catches it when Yawp!'s copy of the work is in
 * hand; this short list catches it when it is not. A lesson on another chapter
 * that uses one of these lines, quoted or told, goes to the repair pass, which
 * says where it really is or puts a line from today's pages in its place.
 */
export type KnownLine = { work: RegExp; title: string; words: RegExp; line: string; chapter: number; where: string };

export const KNOWN_LINES: KnownLine[] = [
  { work: /\bgatsby\b/i, title: 'The Great Gatsby', words: /\bfew honest people\b/i, line: 'I am one of the few honest people that I have ever known.', chapter: 3, where: 'the last line of chapter 3' },
  { work: /\bgatsby\b/i, title: 'The Great Gatsby', words: /\bboats against the current\b/i, line: 'So we beat on, boats against the current, borne back ceaselessly into the past.', chapter: 9, where: 'the last line of the novel (chapter 9)' },
  { work: /\bgatsby\b/i, title: 'The Great Gatsby', words: /\bcan['’]t repeat the past\b/i, line: '"Can\'t repeat the past?" he cried incredulously. "Why of course you can!"', chapter: 6, where: 'chapter 6' },
  { work: /\bgatsby\b/i, title: 'The Great Gatsby', words: /\bvoice is full of money\b/i, line: '"Her voice is full of money," he said suddenly.', chapter: 7, where: 'chapter 7' },
  { work: /\bmockingbird\b/i, title: 'To Kill a Mockingbird', words: /\bconsider things from his point of view\b/i, line: 'You never really understand a person until you consider things from his point of view…', chapter: 3, where: 'chapter 3' },
  { work: /\bmockingbird\b/i, title: 'To Kill a Mockingbird', words: /\bsin to kill a mockingbird\b/i, line: '…remember it\'s a sin to kill a mockingbird.', chapter: 10, where: 'chapter 10' },
  { work: /\bof mice and men\b/i, title: 'Of Mice and Men', words: /\bought to of shot that dog\b/i, line: 'I ought to of shot that dog myself, George.', chapter: 3, where: 'chapter 3, where Candy says it to George' },
];

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The chapter a request is on ("chapter 1", "the opening of chapter one", "day 1 … read the opening"). */
export function chapterAsked(asked: string[]): number | null {
  for (const message of asked) {
    const named = /\bchapter\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(message);
    if (named) return /^\d+$/.test(named[1]!) ? Number(named[1]) : NUMBERS[named[1]!.toLowerCase()]!;
    if (/\b(?:day 1|introduce the (?:novel|book))\b/i.test(message)) return 1;
  }
  return null;
}

export type KnownLineProblem = { what: string; words: string; note: string };

/** A famous line used in a lesson on another chapter, unless the lesson already says where it is. */
export function knownLineProblems(reply: string, asked: string[]): KnownLineProblem[] {
  const chapter = chapterAsked(asked);
  const request = asked.join(' ');
  if (chapter === null) return [];
  const problems: KnownLineProblem[] = [];
  for (const known of KNOWN_LINES) {
    if (!known.work.test(request) || known.chapter === chapter) continue;
    const match = known.words.exec(reply);
    if (!match) continue;
    // Already placed right: "chapter 3" said near it.
    const near = reply.slice(Math.max(0, match.index - 200), match.index + 200);
    if (new RegExp(`\\bchapter\\s+(?:${known.chapter}|${Object.keys(NUMBERS).find((word) => NUMBERS[word] === known.chapter) ?? 'x'})\\b`, 'i').test(near)) continue;
    // The sentence it sits in, as the lesson writes it.
    const start = Math.max(reply.lastIndexOf('\n', match.index), reply.lastIndexOf('. ', match.index) + 1, 0);
    const endAt = reply.slice(match.index).search(/[.!?]["”]?\s|\n/);
    const words = reply.slice(start, endAt < 0 ? undefined : match.index + endAt + 1).trim().slice(0, 200);
    problems.push({
      what: `"${known.line}" is ${known.where} of ${known.title}, and this lesson is on chapter ${chapter}. Wherever the lesson uses it as part of today's pages (a prompt, a task, a slide, the read), use a line from chapter ${chapter} instead, or say plainly that it comes later, in ${known.where}.`,
      words,
      note: `“${known.line.slice(0, 60)}…” is ${known.where}, not chapter ${chapter}.`,
    });
  }
  return problems;
}
