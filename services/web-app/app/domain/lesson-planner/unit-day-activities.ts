/**
 * What a unit day's students mostly do, read from the day's own words, so the
 * unit map can show it at a glance (Kevin, Nov 23: "I almost want less words
 * and I want a picture or emoji that highlights the major activities in each
 * lesson (book for reading, pencil for writing, gavel for debate or seminar,
 * a screen or projector for lecture)"). The day's full text stays one click
 * away; this is the glance.
 */
import type { UnitPlan } from './unit-plan';

export type UnitActivity = 'starter' | 'teach' | 'read' | 'close' | 'discuss' | 'seminar' | 'debate' | 'pairs' | 'film' | 'write' | 'check';

/** Each activity: its words, and its short label, in the order a lesson usually runs. */
const ACTIVITIES: Array<{ kind: UnitActivity; label: string; words: RegExp }> = [
  { kind: 'starter', label: 'Starter', words: /\bclass starter|\bstarter\b|\bdo now\b|\bwarm[- ]up\b|\bquickwrite\b|\bquick write\b/i },
  { kind: 'teach', label: 'Mini-lesson', words: /\bdirect teaching|\bmini[- ]lesson|\blecture|\bteach(?:er)? (?:models?|introduces?|explains?)|\bmodel(?:ing|s)?\b|\bthink[- ]aloud|\bcontext (?:slides?|lesson|talk)|\bbackground\b/i },
  { kind: 'read', label: 'Read', words: /\bread(?:s|ing)? (?:aloud|together|in class|silently)|\bread aloud\b|\bindependent reading\b/i },
  { kind: 'close', label: 'Close reading', words: /\bclose[- ]read|\bannotat|\bpassage analysis\b/i },
  { kind: 'seminar', label: 'Seminar', words: /\bseminar|\bsocratic|\bfishbowl|\binner[/ ]outer\b|\bharkness\b/i },
  { kind: 'debate', label: 'Debate', words: /\bdebate|\bmock trial|\btrial\b|\bfour corners\b|\bspectrum\b/i },
  { kind: 'discuss', label: 'Discuss', words: /\bdiscuss|\bdiscussion|\bshare[- ]out\b|\bquick share\b|\bshare\b|\bwhole[- ]class\b|\bturn and talk\b|\bconversation\b/i },
  { kind: 'pairs', label: 'Pairs', words: /\bpairs?\b|\bpaired\b|\bpartners?\b|\bsmall groups?\b|\bgroups?\b|\bjigsaw\b/i },
  { kind: 'film', label: 'Film', words: /\bfilm\b|\bvideo\b|\bclip\b|\bdocumentary\b/i },
  { kind: 'write', label: 'Write', words: /\bshort response\b|\bessay\b|\bposition paper\b|\bparagraph\b|\bwrit(?:e|es|ing)\b|\bdraft\b|\bjournal\b|\breflection\b/i },
  { kind: 'check', label: 'Exit ticket', words: /\bexit ticket\b|\bquick check\b|\bquiz\b|\bcheck for understanding\b/i },
];

export const ACTIVITY_LABELS: Record<UnitActivity, string> = Object.fromEntries(ACTIVITIES.map((activity) => [activity.kind, activity.label])) as Record<UnitActivity, string>;

type Day = UnitPlan['days'][number];

/** No reading that day ("None", "None — this day is entirely student-driven"). */
const NO_READING = /^\s*(?:none|no reading|n\/a|—|-)\b/i;

/**
 * The day's activities in lesson order, at most five. The reading counts when
 * the day names one; the class starter, the writing and the check from the
 * day's own lines. A day whose words name nothing gets nothing: no guessing.
 */
export function unitDayActivities(day: Pick<Day, 'reading' | 'students' | 'check'>): UnitActivity[] {
  const said = [day.students ?? '', day.check ?? ''].join(' \n ');
  const found = new Set<UnitActivity>();
  for (const activity of ACTIVITIES) if (activity.words.test(said)) found.add(activity.kind);
  if (day.reading && !NO_READING.test(day.reading)) found.add('read');
  // A close reading is a reading; one chip says it.
  if (found.has('close')) found.delete('read');
  // A debate or seminar is the day's talk; pairs inside it are how, not what.
  if (found.has('debate') || found.has('seminar')) {
    found.delete('discuss');
    found.delete('pairs');
  }
  return ACTIVITIES.map((activity) => activity.kind)
    .filter((kind) => found.has(kind))
    .slice(0, 5);
}

/** The reading, short enough for one line of the map ("Antigone, Scene 1 — read aloud in class" → "Antigone, Scene 1"). */
const HOMEWORK = /\b(?:homework|tonight|at home|the night before|before (?:the next )?class)\b/i;

/** A homework part of the reading, in a few words: "Acts 4–5 for homework" → "Acts 4–5". */
function homeworkPart(part: string): string {
  return part
    .replace(/\b(?:assigned |read )?(?:for homework|as homework|at home|tonight)(?: before (?:the next )?class)?\b/gi, '')
    .replace(/\b(?:the night before|before (?:the next )?class)\b/gi, '')
    .replace(/^\s*(?:and|then|plus|with)\s+/i, '')
    .replace(/\b(?:assigned|read|set|due)\b\s*$/i, '')
    .replace(/[\s,;:—–-]+$/, '')
    .trim();
}

export function shortReading(reading: string | undefined | null): string | null {
  if (!reading) return null;
  // Not at "pp. 1–26" or "ch. 3" (Nov 25: "Chapter 1 (pp").
  const parts = reading.split(/\s+[—–]\s+|;\s+|(?<!\b(?:pp?|ch|chs|sc|vol|ll?|no|vv?|st|mr|mrs|ms|dr|jr|sr))\.\s+/i).map((part) => part.trim()).filter(Boolean);
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
  // The homework the day sets is kept on the line, never hidden after a ";" (Nov 30 units).
  // A homework part that names something to read ("Chapters VII–IX"), never a bare "assigned" (Douglass board, Dec 1).
  const homework = parts.slice(1).find((part) => HOMEWORK.test(part) && /\b(?:ch(?:apters?|s?\.)|acts?|scenes?|pages?|pp\.|poems?|essay|section|preface|appendix|book|story)\b|\d/i.test(homeworkPart(part)));
  if (NO_READING.test(reading)) return homework ? cut(`Homework: ${homeworkPart(homework)}`, 70) : null;
  const head = parts[0] ?? reading.trim();
  if (homework && !HOMEWORK.test(head)) return cut(`${cut(head, 50)} · homework: ${homeworkPart(homework)}`, 90);
  return cut(head, 60);
}
