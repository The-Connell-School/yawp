/**
 * A unit map checked in code (fix plan C1–C3, C5, C6; Nov 29–30 units). The
 * instructions ask for each of these, and the maps missed them:
 *
 * - C1, the reading schedule: Douglass's Day 4 "re-read" Chapters VI–VII before
 *   any day assigned them, and set four chapters for one night.
 * - C2, a tracker across the unit: Of Mice and Men had none.
 * - C3, the rubric's "taught on" days: a conclusion marked as taught on Day 13
 *   when Day 11 teaches it; a counterclaim "taught" on a debate day.
 * - C5, Day 1 carries the care note when there is one.
 * - C6, a companion the teacher did not choose, on a day of the map.
 *
 * What code can fix it fixes (C2, C3, C5); what is the teacher's to decide it
 * names in one line after the board (C1, C6).
 */
type Day = { day?: unknown; title?: unknown; objective?: unknown; students?: unknown; reading?: unknown; check?: unknown };
type Map = { days?: Day[]; rubric?: unknown; endsWith?: unknown };

const UNIT = /```yawp-unit\n([\s\S]*?)```/;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const MAX_STUDENTS = 600;

function mapOf(reply: string): { match: RegExpExecArray; map: Map } | null {
  const match = UNIT.exec(reply);
  if (!match) return null;
  try {
    const map = JSON.parse(match[1]!) as Map;
    return Array.isArray(map?.days) ? { match, map } : null;
  } catch {
    return null;
  }
}

const withMap = (reply: string, found: { match: RegExpExecArray; map: Map }) => reply.replace(found.match[0], `\`\`\`yawp-unit\n${JSON.stringify(found.map, null, 2)}\n\`\`\``);

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 };
function numberOf(token: string): number | null {
  if (/^\d+$/.test(token)) return Number(token);
  if (!/^[ivxl]+$/i.test(token)) return null;
  let total = 0;
  const chars = token.toLowerCase().split('');
  chars.forEach((char, i) => {
    const value = ROMAN[char]!;
    const next = ROMAN[chars[i + 1] ?? ''] ?? 0;
    total += value < next ? -value : value;
  });
  return total;
}

/** The chapters a piece of reading names: "Chapters VI–VII", "Chapter 3", "Chapters 1 and 2". */
export function chaptersIn(part: string): number[] {
  const out = new Set<number>();
  for (const match of part.matchAll(/\bch(?:apters?|s?\.)\s+((?:[IVXL]+|\d+)(?:\s*(?:[–-]|to|through|,\s*and|and|&|,)\s*(?:[IVXL]+|\d+))*)/gi)) {
    const tokens = match[1]!.split(/\s*(?:,\s*(?:and\s+)?|\band\b|&)\s*/).filter(Boolean);
    for (const token of tokens) {
      const range = token.split(/\s*(?:[–-]|to|through)\s*/);
      const from = numberOf(range[0]!.trim());
      const to = numberOf((range[1] ?? range[0]!).trim());
      if (from === null || to === null || to < from || to - from > 30) continue;
      for (let n = from; n <= to; n++) out.add(n);
    }
  }
  return [...out];
}

const HOMEWORK = /\b(?:homework|tonight|at home|\(home\)|the night before)\b/i;
const TONIGHT = /\btonight\b|\bfor (?:the next|tomorrow)/i;
const REREAD = /\bre-?read|\breturn(?:s)? to\b|\brevisit/i;

/** The acts a piece of reading names: "Act 4.3 and all of Act 5" → [4, 5]; "Acts 4–5" → [4, 5]. */
export function actsIn(part: string): number[] {
  const out = new Set<number>();
  for (const match of part.matchAll(/\bacts?\s+([IVX]+|\d+)(?:\s*(?:[–-]|to|through|and)\s*([IVX]+|\d+)\b(?![.,]\d))?/gi)) {
    const from = numberOf(match[1]!);
    const to = match[2] ? numberOf(match[2]) : from;
    if (from === null || to === null || to < from || to - from > 5) continue;
    for (let n = from; n <= to; n++) out.add(n);
  }
  return [...out];
}

/** C1: what in the reading schedule the teacher should check, in a few words each. */
export function readingToCheck(reply: string): string[] {
  const found = mapOf(reply);
  if (!found) return [];
  const days = found.map.days ?? [];
  const seenBefore = new Set<number>();
  const notes: string[] = [];
  for (const day of days) {
    const n = typeof day.day === 'number' ? day.day : null;
    const parts = text(day.reading).split(/;\s+|\s+[—–]\s+/);
    // Read before today's class: named today without "tonight", or on an earlier day.
    const readByToday = new Set(seenBefore);
    for (const part of parts) if (!TONIGHT.test(part) && !REREAD.test(part)) for (const c of chaptersIn(part)) readByToday.add(c);
    for (const part of parts) {
      if (!REREAD.test(part)) continue;
      const early = chaptersIn(part).filter((c) => !readByToday.has(c));
      if (early.length && n) notes.push(`Day ${n} rereads chapter${early.length > 1 ? 's' : ''} ${early.join(', ')} before any day assigns ${early.length > 1 ? 'them' : 'it'}`);
    }
    for (const part of parts) {
      if (!HOMEWORK.test(part) || !n) continue;
      const pages = /\b(?:pp?\.|pages?)\s*(\d+)\s*[–-]\s*(\d+)/i.exec(part);
      const count = pages ? Number(pages[2]) - Number(pages[1]) + 1 : Number(/\b(?:about|approx\.?|roughly|~)\s*(\d+)\s*pages\b/i.exec(part)?.[1] ?? 0);
      const chapters = chaptersIn(part).length;
      const acts = actsIn(part);
      if (count > 25) notes.push(`Day ${n}'s homework is about ${count} pages`);
      else if (chapters >= 3) notes.push(`Day ${n}'s homework is ${chapters} chapters in one night`);
      else if (acts.length >= 2) notes.push(`Day ${n}'s homework is Acts ${acts[0]}–${acts[acts.length - 1]} in one night`);
    }
    for (const part of parts) for (const c of chaptersIn(part)) seenBefore.add(c);
  }
  return notes;
}

/** C2: when no day keeps a tracker, each reading day adds a line to one. */
export function withTrackerOnReadingDays(reply: string, { nonfiction = false, book = true }: { nonfiction?: boolean; book?: boolean } = {}): string {
  const found = mapOf(reply);
  // A unit on one book only (G5, Dec 1: a poetry unit with no topic got tracker lines).
  if (!found || !book) return reply;
  // Reading days before the essay is drafted.
  const all = found.map.days ?? [];
  const draftAt = all.findIndex((day) => /\bdraft|\brevis|\bpeer review|\bsubmi/i.test(`${text(day.title)} ${text(day.objective)}`));
  const readingDays = (draftAt < 0 ? all : all.slice(0, draftAt)).filter((day) => {
    const reading = text(day.reading);
    return reading && !/^\s*(?:none|no (?:new )?reading)\b/i.test(reading) && (chaptersIn(reading).length > 0 || actsIn(reading).length > 0 || /\b(?:scene|chapter|pages?|pp\.|section)\b/i.test(reading));
  });
  const withTracker = readingDays.filter((day) => /\btracker\b/i.test(`${text(day.students)} ${text(day.check)}`));
  // A tracker kept on half the reading days or more is the map's own (G5).
  if (!readingDays.length || withTracker.length * 2 >= readingDays.length) return reply;
  const line = nonfiction ? ' Then add one line to the argument tracker: a claim, its evidence (with the page), and who it is meant to move.' : ' Then add one line to the topic tracker: what the reading seems to say about the unit\'s topic, with the page.';
  let changed = false;
  for (const day of readingDays) {
    if (withTracker.includes(day)) continue;
    const students = text(day.students);
    if (!students || students.length + line.length > MAX_STUDENTS) continue;
    day.students = `${students.replace(/\s*$/, '')}${line}`;
    changed = true;
  }
  return changed ? withMap(reply, found) : reply;
}

/** What each kind of criterion is taught under: the words its day's title or objective uses. */
const TAUGHT: Array<[RegExp, RegExp]> = [
  [/\bcounter/i, /\bcounter|\brebut|\bobjection|\bopposing view/i],
  [/\bconclu/i, /\bconclu/i],
  [/\bintroduc|\bopening|\bhook\b/i, /\bintroduc|\bopening|\bhook\b/i],
  [/\bquot|\bevidence|\bintegrat|\bwoven|\bcit(?:e|ing|ation)/i, /\bquot|\bintegrat|\bembed/i],
  [/\banaly|\bexplain/i, /\banaly|\bcommentary/i],
  [/\btopic sentence|\bparagraph|\bstructure|\borganiz/i, /\btopic sentence|\bparagraph|\bstructure|\borganiz|\boutline/i],
  [/\bthesis|\bclaim|\barguable/i, /\bthesis|\barguable|\bclaim\b/i],
];

/** C3: each criterion's "taught on" day is a day that teaches it: moved to the first that does, or taken off when none does. */
export function withTaughtOnChecked(reply: string): string {
  const found = mapOf(reply);
  if (!found || !Array.isArray(found.map.rubric)) return reply;
  const days = found.map.days ?? [];
  const words = (day: Day | undefined) => `${text(day?.title)} ${text(day?.objective)}`;
  let changed = false;
  for (const item of found.map.rubric as Array<{ criterion?: unknown; taughtOn?: unknown }>) {
    const criterion = text(item?.criterion);
    const teaches = TAUGHT.find(([kind]) => kind.test(criterion))?.[1];
    if (!teaches) continue;
    // The first day that teaches it (G6, Dec 1: analysis marked Day 6, taught Day 8).
    const first = days.find((day) => typeof day.day === 'number' && teaches.test(words(day)));
    if (first && item.taughtOn === first.day) continue;
    if (!first && item.taughtOn === undefined) continue;
    if (first) item.taughtOn = first.day;
    else delete item.taughtOn;
    changed = true;
  }
  return changed ? withMap(reply, found) : reply;
}

/** C5: Day 1 opens with the care note when the map has one. */
export function withCareOnDayOne(reply: string): string {
  const found = mapOf(reply);
  if (!found || !/\bcare note\b/i.test(reply.replace(/```[\s\S]*?```/g, ' '))) return reply;
  const one = (found.map.days ?? []).find((day) => day.day === 1);
  const students = text(one?.students);
  const line = ' Start with the care note under the map.';
  if (!one || !students || /\bcare\b|\bcontent (?:note|warning)\b/i.test(students) || students.length + line.length > MAX_STUDENTS) return reply;
  one.students = `${students.replace(/\s*$/, '')}${line}`;
  return withMap(reply, found);
}

/** C6: the days that read a companion the teacher did not choose. */
export function companionDays(reply: string, titles: string[]): Array<{ day: number; title: string }> {
  const found = mapOf(reply);
  if (!found || !titles.length) return [];
  const out: Array<{ day: number; title: string }> = [];
  for (const day of found.map.days ?? []) {
    const said = `${text(day.reading)} ${text(day.students)} ${text(day.title)}`.toLowerCase();
    for (const title of titles) {
      const bare = title.replace(/[“”"]/g, '').toLowerCase();
      if (typeof day.day === 'number' && bare.length >= 4 && said.includes(bare)) out.push({ day: day.day, title: title.replace(/[“”"]/g, '') });
    }
  }
  return out;
}

export const READING_LABEL = '**Reading to check:**';
export const COMPANION_LABEL = '**A companion you did not choose:**';

/** One line each after the board, before its questions: the reading to check, and any companion not chosen. */
export function withUnitNotes(reply: string, { companions = [] }: { companions?: Array<{ day: number; title: string }> } = {}): string {
  const found = mapOf(reply);
  if (!found) return reply;
  const lines: string[] = [];
  const reading = readingToCheck(reply);
  if (reading.length && !reply.includes(READING_LABEL)) lines.push(`${READING_LABEL} ${reading.join('; ')}. Move a reading, or split a night, before you build those days.`);
  if (companions.length && !reply.includes(COMPANION_LABEL)) {
    const named = companions.map((c) => `Day ${c.day} reads “${c.title}”`).join('; ');
    lines.push(`${COMPANION_LABEL} ${named}. Keep it, or ask me to give ${companions.length > 1 ? 'those days' : 'that day'} back to the book.`);
  }
  if (!lines.length) return reply;
  const at = found.match.index + found.match[0].length;
  const rest = reply.slice(at).replace(/^\s*/, '');
  return `${reply.slice(0, at)}\n\n${lines.join('\n\n')}${rest ? `\n\n${rest}` : '\n'}`;
}
