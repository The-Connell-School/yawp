/**
 * Two fixes for literature lessons from the Nov 28 novel retest, made in code
 * because the instructions already say them and the planner still missed:
 *
 * - R27, open on the topic as a question. Of Mice and Men offered the library
 *   starter "We need other people more than we like to admit." beside a
 *   question, and put the claim on the slide. A claim starter is dropped when
 *   a question is offered beside it, and the slide shows the question. When
 *   every starter is a claim, the repair pass writes a question.
 * - L1, meet the people first: names, titles and relationships, never what
 *   they are like. The cast card said "Large, slow, enormously strong", with
 *   the relationship as a note under it. The relationship takes its place.
 */
export type CleanupProblem = { what: string; words: string; note: string };

const STARTER_BLOCK = /```yawp-daily-pages\n([\s\S]*?)```/g;

/** An open prompt that asks students to write from their own lives. */
const OPEN_PROMPT = /^\s*["“]?(?:describe|write about|think (?:of|about)|tell about|imagine|recall|remember|picture|list|choose|pick|explain)\b/i;

/**
 * Whether a starter asks rather than claims: its first sentence is a question
 * or an open prompt. "Power corrupts. Agree or disagree?" opens on a claim
 * (R27's own example); "Is free will real? Agree or disagree…" opens on a question.
 */
export function asks(text: string): boolean {
  const sentences = text.trim().match(/[^.!?]+[.!?]+["”']?/g)?.map((sentence) => sentence.trim()) ?? [text.trim()];
  const first = sentences[0] ?? '';
  const last = sentences[sentences.length - 1] ?? '';
  // A setup then an open question ("Some people are lucky and others aren't. How much does luck shape a life?").
  // Not a claim with a yes-or-no tail ("Once you cross a line… Do you think that's true?"; Macbeth unit, Nov 30).
  const openLast =
    last.endsWith('?') &&
    !/\b(?:agree or disagree|do you agree|true or false|do you (?:think|believe) (?:that|this|it)(?:'s| is)? (?:true|right|fair)|is (?:that|this|it) true|has (?:that|this|it) ever been true)\b/i.test(last);
  return first.endsWith('?') || openLast || OPEN_PROMPT.test(text);
}

type Starter = { block: string; id: string | null; text: string; question: boolean };

function startersIn(reply: string): Starter[] {
  const out: Starter[] = [];
  for (const match of reply.matchAll(STARTER_BLOCK)) {
    const body = match[1]!;
    if (!/^kind:\s*class-starter\s*$/m.test(body)) continue;
    const text = body
      .split('\n')
      .filter((line) => line.trim() && !/^(?:kind|id|title|type|minutes):/i.test(line.trim()))
      .join(' ')
      .trim();
    if (!text) continue;
    out.push({ block: match[0], id: /^id:\s*(\S+)/m.exec(body)?.[1] ?? null, text, question: asks(text) });
  }
  return out;
}

/** The deck's JSON, changed by `change`, written back where it was; the reply as it was when there is no deck. */
function withDeck(reply: string, change: (deck: { slides: Array<Record<string, unknown>> }) => boolean): string {
  const match = /```(yawp-slides)\n([\s\S]*?)```/.exec(reply);
  if (!match) return reply;
  let deck: { slides: Array<Record<string, unknown>> };
  try {
    deck = JSON.parse(match[2]!);
  } catch {
    return reply;
  }
  if (!Array.isArray(deck?.slides) || !change(deck)) return reply;
  return reply.replace(match[0], `\`\`\`${match[1]}\n${JSON.stringify(deck, null, 2)}\n\`\`\``);
}

/** R27: a claim starter offered beside a question is dropped, and its slide shows the question. */
export function withQuestionStarters(reply: string): string {
  const starters = startersIn(reply);
  const question = starters.find((starter) => starter.question);
  const claims = starters.filter((starter) => !starter.question);
  if (!question || !claims.length) return reply;
  let out = reply;
  for (const claim of claims) out = out.replace(new RegExp(`\\n*${claim.block.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), '');
  // "Pick one of the three prompts below" now offers what is left (Nov 29: one or two).
  const left = starters.length - claims.length;
  // "Pick one of the three prompts below", "whichever of the three prompts", "Pick one of the three below:".
  out = out.replace(/\b(one|any|whichever) of (the|these) (?:three|3|two|2)(?: (?:class[- ]starter )?(prompts|starters|options))?\b/gi, (_, which: string, these: string, noun?: string) => {
    const thing = noun ?? 'prompts';
    if (left !== 1) return `${which} of ${these} ${left === 2 ? 'two' : String(left)}${noun ? ` ${noun}` : ''}`;
    return `the ${thing.replace(/s$/, '')}`;
  });
  out = out.replace(/\bUse whichever the\b/g, 'Use the');
  out = out.replace(/\bPick the (prompt|starter|option) below\b/g, 'Use the $1 below');
  return withDeck(out, (deck) => {
    let changed = false;
    for (const slide of deck.slides) {
      if (typeof slide.body === 'string' && claims.some((claim) => slide.body === claim.text)) {
        slide.body = question.text;
        changed = true;
      }
    }
    return changed;
  });
}

/** R27: every starter a claim, so the repair pass writes an open question on its topic. */
export function claimStarterProblems(reply: string): CleanupProblem[] {
  const starters = startersIn(reply);
  if (!starters.length || starters.some((starter) => starter.question)) return [];
  const claim = starters[0]!;
  return [
    {
      what:
        `The class starter "${claim.text}" is a claim for students to agree or disagree with. A literature lesson opens on its topic as an open question about students' own lives ("When does wanting more become dangerous?"). ` +
        'Rewrite the starter, and every slide that shows it, as one such question on the same topic, in students\' words, and remove its "id:" line: it is no longer the library\'s prompt.',
      words: claim.text,
      note: `The class starter “${claim.text.slice(0, 70)}” is a claim to agree with: ask it as an open question instead.`,
    },
  ];
}

/** A list of traits: two to five words or short phrases, separated by commas or semicolons ("Large, slow, enormously strong"; "Lazy, debt-ridden, beloved of music"). */
const TRAITS = /^\s*[A-Za-z][A-Za-z-]*(?:\s+[A-Za-z-]+){0,2}(?:\s*[,;]\s*(?:and\s+)?[A-Za-z][A-Za-z-]*(?:\s+[A-Za-z-]+){0,2}){1,4}\s*\.?\s*$/;

/** A relationship or a title: who someone is to others, never what they are like. */
export const RELATION =
  /\b(?:father|mother|son|daughter|wife|husband|brother|sister|friend|uncle|aunt|cousin|grand\w*|boss|owner|worker|hand|servant|master|partner|neighbou?r|rival|married|lover|fianc\w*|chief|king|queen|prince|princess|lord|lady|leader|elder|priest|teacher|narrator|travels? with|works? for|lives with)\b|['’]s\b/i;

/** Cast lines that say what a character does or is like and no relationship ("Leads; makes the decisions", N1g): for a rewrite. */
export function castLinesToRewrite(reply: string): Array<{ label: string; text: string }> {
  const match = /```yawp-slides\n([\s\S]*?)```/.exec(reply);
  if (!match) return [];
  try {
    const deck = JSON.parse(match[1]!) as { slides?: Array<{ diagram?: { kind?: string; items?: Array<Record<string, unknown>> } }> };
    return (deck.slides ?? []).flatMap((slide) =>
      slide.diagram?.kind === 'cast' && Array.isArray(slide.diagram.items)
        ? slide.diagram.items.flatMap((item) =>
            typeof item.label === 'string' && typeof item.text === 'string' && !RELATION.test(item.text) ? [{ label: item.label, text: item.text }] : []
          )
        : []
    );
  } catch {
    return [];
  }
}

/** The cast card with the rewritten lines in place: name, title and relationship only. */
export function withCastLines(reply: string, lines: Map<string, string>): string {
  if (!lines.size) return reply;
  return withDeck(reply, (deck) => {
    let changed = false;
    for (const slide of deck.slides) {
      const diagram = slide.diagram as { kind?: unknown; items?: Array<Record<string, unknown>> } | undefined;
      if (diagram?.kind !== 'cast' || !Array.isArray(diagram.items)) continue;
      for (const item of diagram.items) {
        const line = typeof item.label === 'string' ? lines.get(item.label) : undefined;
        if (line && RELATION.test(line)) {
          item.text = line;
          changed = true;
        }
      }
    }
    return changed;
  });
}

/** L1: a cast card's list of traits gives way to the relationship it carries as a note. */
export function withCastRelationsOnly(reply: string): string {
  return withDeck(reply, (deck) => {
    let changed = false;
    for (const slide of deck.slides) {
      const diagram = slide.diagram as { kind?: unknown; items?: Array<Record<string, unknown>> } | undefined;
      if (diagram?.kind !== 'cast' || !Array.isArray(diagram.items)) continue;
      for (const item of diagram.items) {
        if (typeof item.text === 'string' && typeof item.note === 'string' && item.note.trim() && TRAITS.test(item.text)) {
          item.text = item.note.trim();
          delete item.note;
          changed = true;
        } else if (typeof item.note === 'string' && TRAITS.test(item.note) && !RELATION.test(item.note)) {
          // A note of traits under a relationship ("Okonkwo's father" / "Lazy, debt-ridden, beloved of music": N5h) goes.
          delete item.note;
          changed = true;
        }
      }
    }
    return changed;
  });
}

/** "(Listen for: ambition costs something.)": what to listen for, a note for the teacher. */
const LISTEN_FOR = /\s*\((?:listen|look) for:?\s+[^)]{2,200}\)/gi;

/**
 * What to listen for is the teacher's (R26), never in what students read
 * (Macbeth with "Ozymandias", Nov 30: "(Listen for: ambition costs
 * something.)" closed the students' writing prompt). It leaves the prompts,
 * starters, exit tickets and slides; on a slide it moves to the notes.
 */
export function withoutListenForStudents(reply: string): string {
  let out = reply.replace(/```(yawp-daily-pages|yawp-exit-ticket|yawp-material)\n([\s\S]*?)```/g, (block, kind: string, body: string) =>
    LISTEN_FOR.test(body) ? `\`\`\`${kind}\n${body.replace(LISTEN_FOR, '')}\`\`\`` : block
  );
  out = withDeck(out, (deck) => {
    let changed = false;
    for (const slide of deck.slides) {
      for (const key of ['title', 'body', 'question', 'stem', 'followUp'] as const) {
        const text = slide[key];
        if (typeof text !== 'string') continue;
        const found = text.match(LISTEN_FOR);
        if (!found) continue;
        slide[key] = text.replace(LISTEN_FOR, '');
        const notes = typeof slide.speakerNotes === 'string' ? slide.speakerNotes : '';
        slide.speakerNotes = `${notes}${notes ? ' ' : ''}${found.map((f) => f.trim().replace(/^\(|\)$/g, '')).join(' ')}`;
        changed = true;
      }
    }
    return changed;
  });
  return out;
}
