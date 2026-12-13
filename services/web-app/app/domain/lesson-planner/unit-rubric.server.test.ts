import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateUnitPlan } from './unit-plan';
import { needsRubric, readRubric, rubricFor, UNTAUGHT_LABEL, untaughtCriteria, withRubric, withUntaughtNote } from './unit-rubric.server';

// Of Mice and Men, three-week unit (Nov 29): no rubric; quotations are taught on Day 13, a day after students draft body paragraphs.
const MICE = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-unit-b-nov-29.md'), 'utf8');
const ANSWER = JSON.stringify({
  rubric: [
    { criterion: 'An arguable thesis about the novel', taughtOn: 10 },
    { criterion: 'Quotations woven into your own sentences', taughtOn: 13 },
    { criterion: 'Analysis that explains how the words work', taughtOn: 0 },
    { criterion: 'A conclusion that goes beyond the thesis', taughtOn: 14 },
  ],
});
const unitOf = (reply: string) => {
  const read = validateUnitPlan(/```yawp-unit\n([\s\S]*?)```/.exec(reply)![1]!);
  return read.ok ? read.unit : null;
};

describe('a unit built backward (S8; Nov 29 units: no rubric, skills graded before they were taught)', () => {
  it('a map with no rubric gets one, written into the map, and the board reads it', async () => {
    expect(needsRubric(MICE)).toBe(true);
    const out = withRubric(MICE, await rubricFor(MICE, async () => ANSWER));
    expect(needsRubric(out)).toBe(false);
    expect(unitOf(out)!.rubric).toEqual([
      { criterion: 'An arguable thesis about the novel', taughtOn: 10 },
      { criterion: 'Quotations woven into your own sentences', taughtOn: 13 },
      { criterion: 'Analysis that explains how the words work' },
      { criterion: 'A conclusion that goes beyond the thesis', taughtOn: 14 },
    ]);
    expect(unitOf(out)!.days).toHaveLength(15);
  });

  it('names what is graded and not taught before students draft (Day 12), right after the board', async () => {
    const out = withUntaughtNote(withRubric(MICE, await rubricFor(MICE, async () => ANSWER)));
    expect(untaughtCriteria(withRubric(MICE, readRubric(ANSWER, 15)))!.draft).toBe(12);
    const line = out.split('\n').find((l) => l.startsWith(UNTAUGHT_LABEL))!;
    expect(line).toContain('Quotations woven into your own sentences');
    expect(line).toContain('Analysis that explains how the words work');
    expect(line).toContain('A conclusion that goes beyond the thesis');
    expect(line).not.toContain('arguable thesis');
    expect(line).toContain('before Day 12');
    expect(out.indexOf(UNTAUGHT_LABEL)).toBeGreaterThan(out.indexOf('```yawp-unit'));
    expect(withUntaughtNote(out)).toBe(out);
  });

  it('says nothing when every criterion is taught before the drafting day', () => {
    const taught = withRubric(MICE, [{ criterion: 'An arguable thesis', taughtOn: 10 }, { criterion: 'Evidence', taughtOn: 9 }, { criterion: 'A counterclaim answered', taughtOn: 11 }]);
    expect(untaughtCriteria(taught)).toBeNull();
    expect(withUntaughtNote(taught)).toBe(taught);
  });

  it('keeps a map that has its own rubric, and keeps the reply when the model fails', async () => {
    const own = withRubric(MICE, [{ criterion: 'A thesis', taughtOn: 10 }, { criterion: 'Evidence', taughtOn: 9 }]);
    expect(needsRubric(own)).toBe(false);
    expect(await rubricFor(own, async () => ANSWER)).toBeNull();
    expect(await rubricFor(MICE, async () => { throw new Error('down'); })).toBeNull();
    expect(withRubric(MICE, null)).toBe(MICE);
    expect(readRubric('{"rubric": [{"criterion": "one"}]}', 15)).toBeNull();
  });

  it('leaves a lesson alone', async () => {
    expect(needsRubric('# A lesson')).toBe(false);
    expect(withUntaughtNote('# A lesson')).toBe('# A lesson');
  });
});

it('the drafting day is the day students draft the essay, not the day they first draft a thesis (Of Mice and Men, Nov 30)', () => {
  const own = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-unit-c-nov-30.md'), 'utf8').replace(/\n\n\*\*Not yet taught[^\n]*/, '');
  // Its own rubric: every criterion taught on Days 8–13, and students draft on Day 14 ("Draft day").
  expect(untaughtCriteria(own)).toBeNull();
  expect(withUntaughtNote(own)).toBe(own);
});

it('an argument essay whose rubric grades no counterclaim is told so (Of Mice and Men, Douglass, Nov 30)', () => {
  const argue = withRubric(MICE.replace(/"endsWith": "[^"]*"/, '"endsWith": "An argument essay on the novel"'), [{ criterion: 'An arguable thesis', taughtOn: 10 }, { criterion: 'Evidence', taughtOn: 9 }]);
  expect(untaughtCriteria(argue)!.criteria).toEqual(['A counterclaim answered (an argument essay needs one, and the rubric does not grade it)']);
  const answered = withRubric(MICE.replace(/"endsWith": "[^"]*"/, '"endsWith": "An argument essay on the novel"'), [{ criterion: 'An arguable thesis', taughtOn: 10 }, { criterion: 'A counterclaim answered', taughtOn: 11 }]);
  expect(untaughtCriteria(answered)).toBeNull();
});

it('an essay written a part a day, with no drafting day, is still told it grades no counterclaim (Of Mice and Men, Nov 30)', () => {
  const parts = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-unit-e-nov-30.md'), 'utf8');
  const untaught = untaughtCriteria(parts)!;
  expect(untaught.draft).toBeNull();
  expect(untaught.criteria).toEqual(['A counterclaim answered (an argument essay needs one, and the rubric does not grade it)']);
  expect(withUntaughtNote(parts)).toContain('Give it a day, or a named part of one, before students draft, or take it off the rubric.');
});
