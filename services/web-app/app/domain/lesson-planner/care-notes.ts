/**
 * Care with hard content (S7; Nov 28 fiction run). The rule is in the
 * instructions, and three of seven novel lessons missed it: Their Eyes Were
 * Watching God's chapter 2 holds Nanny's account of rape and a slur, with no
 * note; Of Mice and Men's note said nothing about a counselor or the slur.
 * Code cannot read a whole book, but it can know the works most often taught
 * and what in them a class needs care with. A lesson on one of them needs a
 * care note for the teacher: how to frame it, a way to opt out, and when to
 * involve a counselor. If it has none, or one without those, the repair pass
 * writes it.
 */
export type HardContent = { work: string; content: string };

/** Commonly taught works, by the names a request uses, and what in them needs care. */
const WORKS: Array<{ names: RegExp; work: string; content: string }> = [
  { names: /\bof mice and men\b/i, work: 'Of Mice and Men', content: 'a racial slur, ableist language, and violence, including killings' },
  { names: /\bto kill a mockingbird\b|\bmockingbird\b/i, work: 'To Kill a Mockingbird', content: 'racial slurs, an accusation of rape, and racist violence' },
  { names: /\btheir eyes were watching god\b/i, work: 'Their Eyes Were Watching God', content: 'sexual violence (Nanny\'s and Leafy\'s stories), a racial slur, and domestic violence' },
  { names: /\bthe outsiders\b/i, work: 'The Outsiders', content: 'gang violence and death' },
  { names: /\bthings fall apart\b/i, work: 'Things Fall Apart', content: 'violence, including against a child, and suicide' },
  { names: /\bmacbeth\b/i, work: 'Macbeth', content: 'murder, including of children, and suicide' },
  { names: /\bhamlet\b/i, work: 'Hamlet', content: 'suicide and murder' },
  { names: /\bromeo and juliet\b/i, work: 'Romeo and Juliet', content: 'suicide' },
  { names: /\blord of the flies\b/i, work: 'Lord of the Flies', content: 'violence among children, including killings' },
  { names: /\bnight\b.*\bwiesel\b|\bwiesel\b.*\bnight\b|\belie wiesel\b/i, work: 'Night', content: 'genocide and the deaths of children' },
  { names: /\bbeloved\b/i, work: 'Beloved', content: 'infanticide, sexual violence and the violence of slavery' },
  { names: /\bthe kite runner\b/i, work: 'The Kite Runner', content: 'sexual assault of a child and violence' },
  { names: /\bspeak\b.*\banderson\b|\blaurie halse anderson\b/i, work: 'Speak', content: 'sexual assault' },
  { names: /\bthe bluest eye\b/i, work: 'The Bluest Eye', content: 'incest and sexual abuse' },
  { names: /\bhuckleberry finn\b|\bhuck finn\b/i, work: 'Adventures of Huckleberry Finn', content: 'racial slurs' },
  { names: /\bthe glass castle\b/i, work: 'The Glass Castle', content: 'neglect and abuse' },
  { names: /\bcaged bird sings\b/i, work: 'I Know Why the Caged Bird Sings', content: 'sexual abuse of a child' },
  { names: /\brichard cory\b/i, work: 'Richard Cory', content: 'suicide' },
  { names: /\bdulce et decorum est\b/i, work: 'Dulce et Decorum Est', content: 'a soldier\'s death in a gas attack, described closely' },
  { names: /\bout,? out\b/i, work: '“Out, Out—”', content: 'a child\'s death in an accident' },
  { names: /\b1984\b|\bnineteen eighty-four\b/i, work: '1984', content: 'torture' },
  { names: /\bnarrative of the life\b|\bfrederick douglass\b/i, work: 'Narrative of the Life of Frederick Douglass', content: 'the violence of slavery, whipping and a racial slur' },
];

/** The work the lesson is on, when it is one a class needs care with: the latest message that says. */
export function hardContentOf(messages: string[]): HardContent | null {
  for (const message of messages) {
    const found = WORKS.find((entry) => entry.names.test(message ?? ''));
    if (found) return { work: found.work, content: found.content };
  }
  return null;
}

const CARE_NOTE = /\bcare note\b|\bcontent (?:note|warning|advisory)\b|\bsensitive (?:content|material)\b|\bbefore (?:you )?read(?:ing)?\b[^.\n]{0,60}\b(?:warn|let (?:students|them) know)\b/i;
const OPT_OUT = /\bopt(?:s|ing)?[- ]out\b|\bstep(?:s|ping)? (?:out|away|outside)\b|\bsit out\b|\b(?:alternative|different|another) (?:reading|assignment|passage|prompt|text)\b|\bmay leave\b|\bbe excused\b|\bneeds? (?:some )?distance\b/i;
const COUNSELOR = /\bcounsel(?:l)?(?:or|ing)\b|\bschool psychologist\b|\bsocial worker\b/i;

export type CareProblem = { what: string; words: string; note: string };

const headingOf = (reply: string) => reply.split('\n').find((line) => /^\s{0,3}#{1,3}\s+\S/.test(line))?.trim() ?? reply.trim().split('\n')[0]!.trim();

/** A lesson on a work with hard content and no full care note, as a problem for the repair pass. */
export function careNoteProblems(reply: string, asked: string[]): CareProblem[] {
  const hard = hardContentOf(asked);
  if (!hard || /```yawp-unit\b/.test(reply)) return [];
  // A lesson, with its headings: never a reply that only asks the teacher something.
  if (!/^\s{0,3}#{1,3}\s+\S/m.test(reply.replace(/```[\s\S]*?```/g, ' '))) return [];
  const hasNote = CARE_NOTE.test(reply);
  const full = hasNote && OPT_OUT.test(reply) && COUNSELOR.test(reply);
  if (full) return [];
  const words = headingOf(reply);
  if (!words) return [];
  return [
    {
      what:
        `This lesson is on ${hard.work}, which contains ${hard.content}. ${hasNote ? 'Its care note is missing a part. ' : ''}` +
        (hasNote ? 'Complete the lesson\'s own care note where it stands; never write a second one. It needs' : 'Under the lesson\'s title, add a short **Care note** for the teacher:') + '  how to frame the hard content before students meet it, a way for a student to opt out (a different passage, stepping out of the read-aloud), when to involve the school counselor, and respectful words to use (a slur is never read aloud by students). Keep it to three or four sentences, in the teacher\'s voice.',
      words,
      note: `${hard.work} contains ${hard.content}: add a care note (framing, a way to opt out, when to involve a counselor) before class.`,
    },
  ];
}

/** The first match of `pattern` in the reply's prose, outside its code fences. */
function proseMatch(reply: string, pattern: RegExp): RegExpExecArray | null {
  const masked = reply.replace(/```[\s\S]*?```/g, (fence) => ' '.repeat(fence.length));
  return new RegExp(pattern.source, pattern.flags.replace('g', '')).exec(masked);
}

/**
 * The care note the repair pass did not write, written in code (N7d, Nov 28:
 * the repair fixed four problems and left Their Eyes Were Watching God with no
 * care note). With no note, a full one goes under the lesson's title; a note
 * missing a part gets that part added at its end. Teacher-facing only.
 */
export function withCareNote(reply: string, asked: string[]): string {
  if (/```yawp-unit\b/.test(reply)) return unitWithCareNote(reply, asked);
  if (!careNoteProblems(reply, asked).length) return reply;
  const hard = hardContentOf(asked)!;
  const masked = reply.replace(/```[\s\S]*?```/g, (fence) => ' '.repeat(fence.length));
  const frame = 'Before students read, tell them in general terms what kind of hard content is coming, without giving away what happens, and why the class reads it.';
  const optOut = 'A student who needs to may step out of the read-aloud or read an alternative passage; let them tell you privately.';
  const counselor = 'If a student is upset by it, check in with them after class and involve the school counselor.';
  const slur = /\bslurs?\b/i.test(hard.content) ? ' Students never read a slur aloud: read past it, or say only that the word is there.' : '';
  const note = proseMatch(reply, CARE_NOTE);
  if (note) {
    // The end of the note's paragraph.
    const end = masked.indexOf('\n\n', note.index);
    const at = end < 0 ? reply.length : end;
    const missing = [...(OPT_OUT.test(masked) ? [] : [optOut]), ...(COUNSELOR.test(masked) ? [] : [counselor])].join(' ');
    return `${reply.slice(0, at).replace(/\s+$/, '')} ${missing}${reply.slice(at)}`;
  }
  const text = `**Care note:** ${hard.work} contains ${hard.content}. ${frame} ${optOut} ${counselor}${slur}`;
  const heading = /^\s{0,3}#{1,3}\s+\S[^\n]*$/m.exec(masked);
  if (!heading) return `${text}\n\n${reply}`;
  const at = heading.index + heading[0].length;
  return `${reply.slice(0, at)}\n\n${text}${reply.slice(at)}`;
}


/**
 * Care for the whole book (U3): a unit map on a work with hard content says so
 * once, above the board, for day 1 to warn of it with respectful words to use.
 * The map's days are the board; the line goes in the prose before it.
 */
function unitWithCareNote(reply: string, asked: string[]): string {
  // The works the map reads count too: a poetry unit chooses its own poems (Richard Cory, Nov 30).
  const readings = /```yawp-unit\b([\s\S]*?)```/.exec(reply)?.[1]?.match(/"reading"\s*:\s*"(?:[^"\\]|\\.)*"/g)?.join('\n') ?? '';
  const hard = hardContentOf([...asked, readings]);
  // A care note outside the board: the map's days never carry one.
  // A care note itself, as a paragraph that starts with one: never a question that mentions one
  // (Macbeth, Dec 1: "3. The unit has a care note to write on Day 1… Want me to draft that?").
  const prose = reply.replace(/```[\s\S]*?```/g, ' ');
  if (!hard || /(?:^|\n)\s*(?:\*\*)?(?:an? )?(?:care|content) (?:note|warning|advisory)\b[^\n]{0,40}:/i.test(prose)) return reply;
  // Right after the board, before its questions: above it, a long lead pushes the board down the page (U1b, Nov 29).
  const fence = /```yawp-unit\b[\s\S]*?```/.exec(reply)!;
  const at = fence.index + fence[0].length;
  const slur = /\bslurs?\b/i.test(hard.content) ? ' Students never read a slur aloud.' : '';
  const text = `**Care note:** ${hard.work} contains ${hard.content}. On day 1, tell students in general terms what kind of hard content is in the book, without giving away what happens, and why the class reads it; give them respectful words to use, and say how a student can step out of a hard scene or talk to you or the school counselor.${slur}`;
  const rest = reply.slice(at).replace(/^\s*/, '');
  return `${reply.slice(0, at)}\n\n${text}${rest ? `\n\n${rest}` : '\n'}`;
}

/**
 * The care note as a dropdown (Kevin, Dec 9). Its paragraph, found by the
 * label that starts it ("**Care note:**", "Content note:", "Care note for Day
 * 1:"), split into the sentence that says what the work holds, which stays in
 * view, and the rest, which opens on a click. Null when there is no such
 * paragraph, or only one sentence to show.
 */
const CARE_NOTE_PARAGRAPH =
  /(?:^|\n\n)[ \t]*(?:\*\*|__)?(?:an? )?(?:care|content) (?:note|warning|advisory)\b[^\n:*]{0,40}(?::\s*(?:\*\*|__)|(?:\*\*|__)\s*:|:)[ \t]*([\s\S]*?)(?=\n\n|$)/i;

export function splitCareNote(
  markdown: string
): { before: string; summary: string; body: string; after: string } | null {
  const found = CARE_NOTE_PARAGRAPH.exec(markdown);
  if (!found) return null;
  const text = found[1]!.trim();
  const first = /^[\s\S]*?[.!?](?:["”’)]*)(?=\s|$)/.exec(text)?.[0];
  if (!first) return null;
  const body = text.slice(first.length).trim();
  if (!body) return null;
  return {
    before: markdown.slice(0, found.index).trim(),
    summary: first.trim(),
    body,
    after: markdown.slice(found.index + found[0].length).trim(),
  };
}
