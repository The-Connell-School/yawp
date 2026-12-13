import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateUnitPlan } from './unit-plan';
import { chaptersIn, COMPANION_LABEL, companionDays, READING_LABEL, readingToCheck, withCareOnDayOne, withTaughtOnChecked, withTrackerOnReadingDays, withUnitNotes } from './unit-shape';

const fixture = (name: string) => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');
const DOUGLASS = fixture('reply-douglass-unit-nov-30.md');
const MICE_D = fixture('reply-mice-unit-d-nov-30.md');
const MICE_F = fixture('reply-mice-unit-f-nov-30.md');
const ANTIGONE = fixture('reply-antigone-unit-nov-30.md');
const unit = (reply: string) => {
  const read = validateUnitPlan(/```yawp-unit\n([\s\S]*?)```/.exec(reply)![1]!);
  if (!read.ok) throw new Error(read.reason);
  return read.unit;
};

describe('the reading schedule (C1; Douglass, Nov 30)', () => {
  it('reads chapters, roman or not, ranges and lists', () => {
    expect(chaptersIn('Chapters VI–VII re-read in class')).toEqual([6, 7]);
    expect(chaptersIn('Chapters V–VIII for homework tonight')).toEqual([5, 6, 7, 8]);
    expect(chaptersIn('Chapter 3 (second half) and Chapter 4')).toEqual([3, 4]);
    expect(chaptersIn('Chapters 1 and 2')).toEqual([1, 2]);
  });

  it('names a reread before any day assigns it, and four chapters in a night', () => {
    const notes = readingToCheck(DOUGLASS);
    expect(notes).toContain('Day 4 rereads chapters 6, 7 before any day assigns them');
    expect(notes).toContain("Day 4's homework is 4 chapters in one night");
    // Day 3 rereads Chapter I, which Day 2 assigned: fine.
    expect(notes.some((note) => note.startsWith('Day 3 rereads'))).toBe(false);
  });

  it('says it once after the board, before the questions', () => {
    const out = withUnitNotes(DOUGLASS);
    expect(out.indexOf(READING_LABEL)).toBeGreaterThan(out.indexOf('```yawp-unit'));
    expect(out.indexOf(READING_LABEL)).toBeLessThan(out.indexOf('**Before you build'));
    expect(withUnitNotes(out)).toBe(out);
  });
});

describe('a tracker across the unit (C2; Of Mice and Men had none)', () => {
  it('each reading day adds a line to the topic tracker; days with no reading do not', () => {
    expect(MICE_D).not.toMatch(/tracker/i);
    const days = unit(withTrackerOnReadingDays(MICE_D)).days;
    expect(days.find((d) => d.day === 2)!.students).toContain('add one line to the topic tracker');
    expect(days.find((d) => d.day === 8)!.students).not.toContain('tracker');
  });
  it('a nonfiction unit keeps an argument tracker; a map that has a tracker is left', () => {
    expect(unit(withTrackerOnReadingDays(MICE_D, { nonfiction: true })).days.find((d) => d.day === 2)!.students).toContain('argument tracker');
    const has = withTrackerOnReadingDays(MICE_D);
    expect(withTrackerOnReadingDays(has)).toBe(has);
  });
});

describe('the rubric\'s "taught on" days are days that teach it (C3)', () => {
  it('moves the conclusion from Day 13 to Day 11, where it is taught (U1f)', () => {
    const rubric = unit(withTaughtOnChecked(MICE_F)).rubric!;
    expect(rubric.find((r) => /conclusion/i.test(r.criterion))!.taughtOn).toBe(11);
  });
  it('takes the day off a counterclaim no day teaches (Antigone: a debate on Day 5)', () => {
    const rubric = unit(withTaughtOnChecked(ANTIGONE)).rubric!;
    expect(rubric.find((r) => /counterclaim/i.test(r.criterion))!.taughtOn).toBeUndefined();
  });
});

describe('Day 1 and companions (C5, C6)', () => {
  it('Day 1 opens with the care note when the map has one', () => {
    const withNote = MICE_D.includes('**Care note') ? MICE_D : MICE_D.replace(/```\n\n/, '```\n\n**Care note:** A slur and violence.\n\n');
    expect(unit(withCareOnDayOne(withNote)).days[0]!.students).toContain('Start with the care note under the map.');
  });
  it('names a day that reads a companion the teacher did not choose (Douglass Day 8)', () => {
    const days = companionDays(DOUGLASS, ['We Wear the Mask', 'If We Must Die']);
    expect(days.map((d) => d.day)).toContain(8);
    expect(withUnitNotes(DOUGLASS, { companions: days })).toContain(`${COMPANION_LABEL} Day 8 reads “We Wear the Mask”`);
  });
});

describe('the unit checks after the Dec 1 round (G5–G7, G9)', () => {
  const DOUG = fixture('reply-douglass-unit-dec-1.md');
  const MAC = fixture('reply-macbeth-unit-dec-1.md');
  const POEMS = fixture('reply-poetry-unit-dec-1.md');

  it('G7: "Chapters II, III, and IV" is three chapters; two acts in a night is named (Macbeth)', () => {
    expect(chaptersIn('Chapters II, III, and IV for homework')).toEqual([2, 3, 4]);
    expect(readingToCheck(DOUG)).toContain("Day 3's homework is 3 chapters in one night");
    expect(readingToCheck(MAC).some((note) => /Acts 4–5 in one night/.test(note))).toBe(true);
  });

  it('G5: no tracker lines in a unit that is not on one book', () => {
    expect(withTrackerOnReadingDays(POEMS, { book: false })).toBe(POEMS);
  });

  it('G6: each criterion moves to the first day that teaches it (quotations Day 6 in Macbeth)', () => {
    const rubric = unit(withTaughtOnChecked(MAC)).rubric!;
    expect(rubric.find((r) => /quotation/i.test(r.criterion))!.taughtOn).toBe(6);
  });

  it('G9: a care note not in bold still gets Day 1 its pointer', () => {
    const plain = MICE_D.replace(/```\n\n/, '```\n\nA care note for Day 1: the novel uses a slur.\n\n');
    expect(unit(withCareOnDayOne(plain)).days[0]!.students).toContain('Start with the care note');
  });
});
