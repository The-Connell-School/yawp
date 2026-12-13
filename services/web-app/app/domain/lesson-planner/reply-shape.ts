/**
 * The reply's own words, kept to what a teacher needs (Kevin, Nov 23: the
 * unit reply was "a wall of text"; it opened "Good — I have everything I
 * need. I'll write all the prompts myself and build the map around the
 * Socratic seminar." and put five paragraphs before the map). The planner is
 * told both rules and breaks them, so they are kept here. Nothing inside a
 * fenced block is touched.
 */

const FENCE = /^\s*(```|~~~)/;

/**
 * The planner narrating its own work: what it has, what it searched, what it
 * will write itself, what it is about to do. Each is a whole sentence of the
 * reply's prose; the sentence goes, and a paragraph left empty goes with it.
 */
const PROCESS_TALK = [
  /\bI (?:now )?have (?:everything|all|what) I need\b/i,
  /\bI['’]ll (?:write|draft|create|make|build)\b[^.!?]*\b(?:myself|from scratch)\b/i,
  /\bI['’]ll\b[^.!?]*\bbuild the (?:full |whole )?(?:lesson|unit|map|deck)\b[^.!?]*\bnow\b/i,
  /\bis in the public domain, so (?:I|all|every|the|its|it|we)\b/i,
  /\bis in the public domain\b[^.!?]*\bso\b/i,
  // Nov 29 units: "The *Narrative* is public domain, so key passages can go…", "Good — I have the library results, the assignment types, and the companion options."
  /\bis (?:in the )?public[- ]domain\b[^.!?]*\bso\b/i,
  /\bI (?:now )?have the (?:library |search )?results\b/i,
  // Nov 30 companion lessons: "Good — "Richard Cory" is the right companion here."
  /^\s*Good\s*[—–-]+\s/,
  // "…public domain edition…, so I've quoted it exactly on the handout" (Nov 30).
  /\bso I['’]ve quoted\b/i,
  /\bis the right companion\b/i,
  /\bI['’]m using\b.*\b(?:translation|edition|text)\b/i,
  // Nov 26: "One companion text came back that fits this unit well: …"
  /\b(?:came back|turned up|the search (?:returned|found)|the (?:library|tool) (?:returned|gave))\b/i,
  // Nov 26: "Good — both decks are solid and I can place them precisely."
  /\bI can (?:place|use|fit|slot|build) (?:them|it|these|both)\b/i,
  /\b(?:both|the|these) (?:decks?|lessons?|materials?) (?:is|are) (?:solid|strong|good|great)\b/i,
  // Nov 26: "I've used F. Storr's 1912 translation throughout (public domain), so…"
  /\bI['’]ve used\b.*\b(?:translation|edition|text)\b/i,
  /^(?:Now|And now|Next),? (?:for|here['’]s|here is) the (?:deck|handout|slides|slide deck|materials?)\b/i,
  /^(?:Now )?(?:let me|I['’]ll now|I will now|now I['’]ll)\s+(?:build|write|draft|put|make|create|pull|search|look)\b/i,
  /\b(?:nothing|no lessons?|no decks?) in the (?:Teacher['’]s )?Lounge (?:covers|matches|fits)\b/i,
  /\bthe (?:Short Response|class starter|Daily Pages|writing lesson) library (?:has|had|doesn['’]t have|does not have)\b/i,
  /\bI (?:searched|looked through|checked) (?:the )?(?:Lounge|library|Teacher['’]s Lounge|class starters?|Short Responses?)\b/i,
  // Nov 25: "The Lounge has no García Márquez–specific material, so the unit is built from scratch."
  /\b(?:the )?(?:Teacher['’]s )?(?:Lounge|library) (?:has|had) (?:no|nothing)\b/i,
  /\b(?:is|was) built from scratch\b/i,
  /\bI['’]ve (?:written|drafted|created|made|built)\b[^.!?]*\b(?:myself|from scratch)\b/i,
  // Nov 28 (fiction run): "Of Mice and Men (1937) is still in copyright, so I'll use labeled slots for the text."
  /\bis (?:still )?(?:in|under) copyright\b[^.!?]*\bso (?:I|I['’]ll|I will|we|the|its|it|all)\b/i,
  // "I'll write a Short Response prompt since the library has none for this text and scene."
  /\bI['’]ll (?:write|draft|create|make)\b[^.!?]*\b(?:since|because|as)\b[^.!?]*\b(?:library|Lounge)\b/i,
  /\bthe (?:library|Lounge) has (?:none|nothing|no)\b/i,
  // "For the class starter I have strong options." "Building now."
  /\bI have (?:strong|good|great|several|solid) options\b/i,
  /^Building (?:it |this |the (?:lesson|deck|unit|plan) )?now\.?$/i,
  // "Here is the Act 1, Scene 1 handout for students, and the slide deck follows."
  /\b(?:and )?the (?:slide )?deck follows\b/i,
  // "Now the deck:"
  /^(?:Now|And now|Next),?\s+the (?:deck|handout|slides|slide deck|materials?)\s*[:.]?$/i,
];

/** A sentence that is only "Good —", "Great!" or "Okay." on its own says nothing either. */
const BARE_OPENER = /^(?:good|great|okay|ok|alright|all right|perfect|got it)\s*[—–,.!:-]*\s*$/i;

function splitSentences(paragraph: string): string[] {
  // Not after an initial ("F. Storr", "Martin Luther King Jr." is fine): one sentence, not two.
  return paragraph.split(/(?<=[.!?:])(?<!\b[A-Z]\.)\s+(?=[A-Z“"'‘(*])/);
}

/** A paragraph with its process talk taken out; '' when nothing is left. */
function withoutTalk(paragraph: string): string {
  // A list, heading, quotation or table; an *italic* title opening a sentence is not a bullet (Nov 28).
  if (/^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|\|)/.test(paragraph)) return paragraph;
  const sentences = splitSentences(paragraph.trim());
  // "Good — I have everything I need." opens with its own little word: split it off first.
  const kept = sentences
    .map((sentence) => sentence.replace(/^(?:good|great|okay|ok|alright|perfect)\s*[—–-]\s*/i, (lead) => (PROCESS_TALK.some((talk) => talk.test(sentence.slice(lead.length))) ? '' : lead)))
    .filter((sentence) => !PROCESS_TALK.some((talk) => talk.test(sentence)) && !BARE_OPENER.test(sentence.trim()));
  if (kept.length === sentences.length) return paragraph;
  return kept.join(' ').trim();
}

type Part = { fenced: boolean; text: string };

/** The reply as prose paragraphs and fenced blocks, in order. */
function partsOf(reply: string): Part[] {
  const parts: Part[] = [];
  let inFence = false;
  let current: string[] = [];
  const flush = (fenced: boolean) => {
    if (current.length) parts.push({ fenced, text: current.join('\n') });
    current = [];
  };
  for (const line of reply.split('\n')) {
    if (FENCE.test(line)) {
      if (!inFence) {
        flush(false);
        inFence = true;
        current.push(line);
      } else {
        current.push(line);
        flush(true);
        inFence = false;
      }
      continue;
    }
    if (inFence) current.push(line);
    else if (!line.trim()) {
      flush(false);
    } else current.push(line);
  }
  flush(inFence);
  return parts;
}

function joinParts(parts: Part[]): string {
  return parts
    .map((part) => part.text)
    .filter((text) => text.trim())
    .join('\n\n');
}

/** The reply without the planner narrating its own process. */
export function withoutProcessTalk(reply: string): string {
  const parts = partsOf(reply);
  let changed = false;
  const kept = parts.map((part) => {
    if (part.fenced) return part;
    const text = withoutTalk(part.text);
    if (text !== part.text) changed = true;
    return { ...part, text };
  });
  return changed ? joinParts(kept) : reply;
}

const INTRO_TO_MAP = /^(?:here['’]?s|here is|below is|this is)\b[^.!?\n]{0,80}\b(?:map|unit|days?|plan|arc)\b[^.!?\n]{0,40}:$/i;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})$/;

/** The most sentences before a unit map; the rest of the prose goes after it. */
const LEAD_SENTENCES = 2;

/**
 * A unit's map first (Kevin, Nov 23): at most two sentences before it, and
 * everything else the planner wrote before it (its reasons, its questions)
 * moved under it, where a teacher reads it after seeing the days.
 */
export function withUnitMapFirst(reply: string): string {
  const parts = partsOf(reply);
  const at = parts.findIndex((part) => part.fenced && /^\s*```yawp-unit\b/.test(part.text));
  if (at <= 0) return reply;
  const before = parts.slice(0, at);
  const prose = before;
  const proseText = prose.filter((part) => !part.fenced);
  const firstPlain = proseText.findIndex((part) => !/^\s*(?:[-*+]|\d+[.)]|#{1,6}|>|\|)/.test(part.text));
  if (firstPlain < 0) return reply;
  const sentences = splitSentences(proseText[firstPlain]!.text.trim());
  const lead = sentences.slice(0, LEAD_SENTENCES).join(' ');
  const restOfFirst = sentences.slice(LEAD_SENTENCES).join(' ');
  const moved = [
    ...(restOfFirst ? [{ fenced: false, text: restOfFirst }] : []),
    ...prose.filter((part) => part !== proseText[firstPlain]),
  ];
  // A line that only introduces the map ("Here's the full eight-day map:") or a
  // bare rule says nothing once it sits under the map (Nov 25): it goes.
  const kept = moved.filter((part) => part.fenced || !(INTRO_TO_MAP.test(part.text.trim()) || RULE.test(part.text.trim())));
  if (!moved.length) return reply;
  return joinParts([{ fenced: false, text: lead }, parts[at]!, ...kept, ...parts.slice(at + 1).filter((part) => part.fenced || !RULE.test(part.text.trim()))]);
}

/**
 * A line of the class-starter cluster the planner is told to show the teacher:
 * "- **Day 1** — 'How do people gain power?'", "- Days 2 and 5: “…”",
 * "- Day 3 (FW-013): *…*". The day numbers, then the prompt in quotation marks
 * or italics.
 */
const STARTER_LINE =
  /^\s*(?:[-*+]|\d+[.)])\s+\**(Days?\s+[\d\s,&–-]+(?:and\s+\d+)?)\**\s*(?:\([^)]*\))?\**\s*[—–:-]+\s*\**\s*(?:Class starter:?\s*)?[“"‘'*_]+(.+?)[”"’'*_]+\.?\s*(?:\([^)]*\))?\s*$/i;

function dayNumbers(head: string): number[] {
  const range = head.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    return to >= from && to - from < 30 ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : [];
  }
  return [...head.matchAll(/\d+/g)].map((m) => Number(m[0]));
}

/**
 * The unit's class starters on the days they open (Kevin, Nov 25: the
 * planner listed them under the map, "Day 1 — '…'" eight times over, a wall
 * of text set apart from the days). Each prompt goes onto its day's row,
 * where the board shows it, and the list and its lead-in leave the prose. A
 * day the planner already gave a starter keeps its own.
 */
export function withStartersOnDays(reply: string): string {
  const parts = partsOf(reply);
  const at = parts.findIndex((part) => part.fenced && /^\s*```yawp-unit\b/.test(part.text));
  if (at < 0) return reply;
  const fence = parts[at]!.text;
  const open = fence.indexOf('\n');
  const close = fence.lastIndexOf('```');
  let unit: { days?: Array<Record<string, unknown>> };
  try {
    unit = JSON.parse(fence.slice(open + 1, close));
  } catch {
    return reply;
  }
  if (!Array.isArray(unit.days)) return reply;

  const found = new Map<number, string>();
  const kept: Part[] = [];
  for (const part of parts) {
    if (part.fenced) {
      kept.push(part);
      continue;
    }
    const lines = part.text.split('\n');
    const matches = lines.map((line) => line.match(STARTER_LINE));
    if (matches.filter(Boolean).length < 2) {
      kept.push(part);
      continue;
    }
    matches.forEach((match) => {
      if (!match) return;
      for (const n of dayNumbers(match[1]!)) if (!found.has(n)) found.set(n, match[2]!.trim());
    });
    const rest = lines.filter((_, i) => !matches[i]);
    // "Here are the class starters across the unit:" goes with its list.
    const text = rest.length === 1 && /:\s*$/.test(rest[0]!) ? '' : rest.join('\n');
    if (!text.trim() && kept.length && !kept[kept.length - 1]!.fenced && /:\s*$/.test(kept[kept.length - 1]!.text) && splitSentences(kept[kept.length - 1]!.text.trim()).length <= 2) {
      kept.pop();
    }
    kept.push({ fenced: false, text });
  }
  if (!found.size) return reply;

  for (const day of unit.days) {
    const n = typeof day.day === 'number' ? day.day : null;
    if (n !== null && found.has(n) && !day.starter && !day.classStarter) day.starter = found.get(n);
  }
  const block = { fenced: true, text: `${fence.slice(0, open)}\n${JSON.stringify(unit, null, 2)}\n\`\`\`` };
  return joinParts(kept.map((part) => (part.text === fence && part.fenced ? block : part)));
}

/**
 * What a unit is built for is said once, on the board (Nov 26: the Gatsby
 * reply said it on the board and again in italics under it), and a card's
 * lead-in never ends on a heading with nothing under it ("One short card:
 * **Before you build:**").
 */
export function withoutRepeatedPurpose(reply: string): string {
  const parts = partsOf(reply);
  const unit = parts.find((part) => part.fenced && /^\s*```yawp-unit\b/.test(part.text));
  const asks = parts.some((part) => part.fenced && /^\s*```yawp-ask\b/.test(part.text));
  const saysPurpose = Boolean(unit && /"builtFor"\s*:/.test(unit.text));
  let changed = false;
  const kept = parts
    .map((part) => {
      if (part.fenced) return part;
      let text = part.text;
      if (saysPurpose) {
        const lines = text.split('\n').filter((line) => !/^\s*[*_]*\s*Built for:/i.test(line));
        text = lines.join('\n');
      }
      if (asks) text = text.replace(/\s*\*\*Before you build:?\*\*\s*$/i, '').replace(/\s*One short card:?\s*$/i, '');
      if (text !== part.text) changed = true;
      return { ...part, text };
    });
  return changed ? joinParts(kept) : reply;
}

/** A care note for the teacher (U3): a paragraph headed so, or one that warns of the book's content. */
const CARE_LINE = /^\s*\*\*Care note\b|\b(?:content (?:note|warning|advisory)|sensitive (?:content|material)|trigger warning|racial slurs?|counsel(?:l)?(?:or|ing))\b/i;
/** The closing invitation: "Just build Day 1 if the map looks right." */
const BUILD_LINE = /\bbuild day 1\b/i;

/**
 * Nothing after a unit's board but its questions (Nov 29 units: the Of Mice
 * and Men map ended "The recurring class starters below are drawn from the
 * library…" with no starters below, and Douglass's with "The essay prompt is
 * open enough for fifteen defensible theses"). Plain prose after the board
 * goes; the **Before you build:**
 * questions, the line inviting Day 1, lists and other blocks stay. A care
 * note, or a paragraph that warns of the book's content, is kept, right after
 * the board (the page draws the board under its lead only when the lead is
 * short).
 */
export function withUnitTail(reply: string): string {
  const parts = partsOf(reply);
  const at = parts.findIndex((part) => part.fenced && /^\s*```yawp-unit\b/.test(part.text));
  if (at < 0) return reply;
  const care: Part[] = [];
  const after: Part[] = [];
  let changed = false;
  // Bullets belong to the questions; before them they are the planner's remarks
  // moved under the board (Macbeth, Nov 30: "- One companion text came up…").
  let questions = false;
  for (const part of parts.slice(at + 1)) {
    if (part.fenced) {
      after.push(part);
      continue;
    }
    const kept: string[] = [];
    for (const paragraph of part.text.split(/\n[ \t]*\n/)) {
      const text = paragraph.trim();
      if (!text) continue;
      if (/^\*\*(?:Before you build|Check before class)/i.test(text)) questions = true;
      if (CARE_LINE.test(text) && !questions) {
        care.push({ fenced: false, text });
        changed = true;
      } else if (/^(?:\d+[.)]\s|#{1,6}\s|\*\*Before you build|\*\*Check before class|\*Quotations\b|\*\*Not yet taught|\*\*Reading to check|\*\*A companion you did not choose|>|\|)/i.test(text) || (questions && /^[-*+]\s/.test(text)) || BUILD_LINE.test(text)) kept.push(paragraph);
      else changed = true;
    }
    after.push({ fenced: false, text: kept.join('\n\n') });
  }
  // A lead that ends on a colon points at what no longer follows it ("A few things to note before you look it over:").
  const before = parts.slice(0, at).map((part) => {
    if (part.fenced || !/:\s*$/.test(part.text)) return part;
    const sentences = splitSentences(part.text.trim());
    if (sentences.length < 2) return part;
    changed = true;
    return { ...part, text: sentences.slice(0, -1).join(' ') };
  });
  if (!changed) return reply;
  // The care note right after the board, before its questions: above it, a long lead pushes the board down the page.
  return joinParts([...before, parts[at]!, ...care, ...after]);
}

/**
 * No companion offered to a lesson that asked for none (F3; Gatsby from the
 * teacher's pages, Nov 30: the reply ended "Care note on "Richard Cory": it
 * ends with a suicide… Happy to build a companion lesson around either one").
 * In a lesson (not a unit, whose map may offer one as a question), a paragraph
 * outside the blocks that names a companion from Yawp!'s library, or offers a
 * companion lesson, is taken out when the request asked for no companion.
 */
export function withoutUnaskedCompanionOffers(reply: string, { titles, askedForOne }: { titles: string[]; askedForOne: boolean }): string {
  if (askedForOne || /```yawp-unit\b/.test(reply)) return reply;
  const names = titles.map((title) => title.replace(/[“”"]/g, '').trim().toLowerCase()).filter((title) => title.length >= 4);
  const parts = partsOf(reply);
  let changed = false;
  const kept = parts.map((part) => {
    if (part.fenced) return part;
    const paragraphs = part.text.split(/\n[ \t]*\n/).filter((paragraph) => {
      // The teacher's notes are never touched (Things Fall Apart, Dec 1: a note on
      // Achebe's title, from "The Second Coming", took the whole list with it).
      if (/^\s*\*\*Check before class/i.test(paragraph) || /^\s*[-*]\s/.test(paragraph) || /^\s*#/.test(paragraph)) return true;
      const text = paragraph.toLowerCase();
      const offer = /\bcompanion (?:lesson|text|poem)s?\b/.test(text) && /\b(?:happy to|want me to|would you like|i can|offer|build|pair)\b/.test(text);
      // A companion named and offered or cared for, not merely mentioned.
      const named = names.some((name) => text.includes(name)) && /\b(?:companion|pair(?:ed|ing)?|care note on|happy to|would you like|want me to)\b/.test(text);
      if (offer || named) {
        changed = true;
        return false;
      }
      return true;
    });
    return { ...part, text: paragraphs.join('\n\n') };
  });
  return changed ? joinParts(kept) : reply;
}

/**
 * At most four questions on the card (I2; Dec 1: the Odyssey and Frankenstein
 * cards asked six: class, minutes, goal, balance, ending, companion, though the
 * instructions say four). A question is a control kind; its options are one.
 * What to leave out first: the balance, then the ending, then the activities.
 */
export function withCardOfFour(reply: string): string {
  return reply.replace(/```yawp-ask\n([\s\S]*?)```/g, (block, body: string) => {
    const lines = body.split('\n').filter((line) => line.trim());
    const kindOf = (line: string) => line.trim().split(/[:\s]/)[0]!.toLowerCase();
    const kinds = [...new Set(lines.map(kindOf))];
    if (kinds.length <= 4) return block;
    const drop = new Set<string>();
    for (const kind of ['balance', 'leads', 'activities']) if (kinds.length - drop.size > 4 && kinds.includes(kind)) drop.add(kind);
    if (!drop.size) return block;
    return `\`\`\`yawp-ask\n${lines.filter((line) => !drop.has(kindOf(line))).join('\n')}\n\`\`\``;
  });
}
