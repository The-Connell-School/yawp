import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildDayRequest,
  buildUnitContext,
  hasUnitPlan,
  inlineUnitPlan,
  markFailedUnitPlans,
  readUnitPlan,
  validateUnitPlan,
  withReadableUnitJson,
  withStrayQuotesEscaped,
} from './unit-plan';

function block(body: unknown): string {
  return '```yawp-unit\n' + JSON.stringify(body, null, 2) + '\n```';
}

const threeDays = {
  title: 'Writing the literary analysis paragraph',
  subtitle: 'English 10 · 3 periods',
  endsWith: 'A single analysis paragraph on a passage they choose',
  days: [
    {
      day: 1,
      title: 'What a claim is',
      objective: 'Tell a claim apart from a summary',
      students: 'Sort ten sentences into claim or summary, then argue the ties',
      buildsTo: 'They need a claim before they can support one',
      check: 'Exit ticket: write one claim about the passage',
      minutes: 50,
    },
    {
      day: 2,
      title: 'Evidence that earns its place',
      objective: 'Choose a quote that proves the claim',
      students: 'Match claims to the strongest of three quotes, then justify',
      check: 'Two quote choices with a reason each',
      minutes: 50,
    },
    {
      day: 3,
      title: 'Putting it together',
      objective: 'Draft the full paragraph',
      students: 'Draft, then swap and mark up a partner’s',
      minutes: 50,
    },
  ],
};

describe('readUnitPlan', () => {
  test('lifts the map out of the reply', () => {
    const outcome = readUnitPlan(
      "Here's the arc.\n\n" + block(threeDays) + '\n\nWant me to build day 1?'
    );
    expect(outcome.kind).toBe('unit');
    if (outcome.kind !== 'unit') return;
    expect(outcome.unit.days).toHaveLength(3);
    expect(outcome.unit.title).toBe('Writing the literary analysis paragraph');
    // The JSON never reaches the teacher.
    expect(outcome.body).toBe("Here's the arc.\n\nWant me to build day 1?");
    expect(outcome.body).not.toContain('{');
  });

  test('finds nothing in a reply with no map', () => {
    expect(readUnitPlan('## Warm-up\n\nFour minutes.').kind).toBe('none');
    expect(hasUnitPlan('## Warm-up')).toBe(false);
  });

  test('does not mistake a slide deck for a unit', () => {
    const deck =
      '```yawp-slides\n{"title":"T","slides":[{"layout":"title","title":"T","speakerNotes":"n","minutes":1}]}\n```';
    expect(readUnitPlan(deck).kind).toBe('none');
  });

  test('orders the days the way they will be taught', () => {
    const outcome = readUnitPlan(
      block({
        ...threeDays,
        days: [threeDays.days[2], threeDays.days[0], threeDays.days[1]],
      })
    );
    if (outcome.kind !== 'unit') throw new Error('expected a unit');
    expect(outcome.unit.days.map((day) => day.day)).toEqual([1, 2, 3]);
  });

  test('numbers the days when the model forgot to', () => {
    // It writes them in sequence and leaves the number off far more often than
    // it numbers them wrongly.
    const outcome = readUnitPlan(
      block({
        title: 'A unit',
        days: threeDays.days.map(({ day: _unused, ...rest }) => rest),
      })
    );
    if (outcome.kind !== 'unit') throw new Error('expected a unit');
    expect(outcome.unit.days.map((day) => day.day)).toEqual([1, 2, 3]);
  });

  test('accepts the field names the model reaches for', () => {
    const outcome = readUnitPlan(
      block({
        name: 'A unit',
        finalAssignment: 'An analysis paragraph',
        days: [
          {
            number: 1,
            title: 'Claims',
            goal: 'Tell a claim from a summary',
            activity: 'Sort ten sentences',
            leadsTo: 'Day 2 needs a claim to support',
            assessment: 'One claim on an exit ticket',
          },
        ],
      })
    );
    if (outcome.kind !== 'unit') throw new Error('expected a unit');
    expect(outcome.unit.title).toBe('A unit');
    expect(outcome.unit.endsWith).toBe('An analysis paragraph');
    expect(outcome.unit.days[0]).toMatchObject({
      day: 1,
      objective: 'Tell a claim from a summary',
      students: 'Sort ten sentences',
      buildsTo: 'Day 2 needs a claim to support',
      check: 'One claim on an exit ticket',
    });
  });
});

describe('readUnitPlan — a map that will not render', () => {
  test('strips the block rather than printing braces at a teacher', () => {
    const outcome = readUnitPlan(
      'Here you go.\n\n```yawp-unit\n{"days":[{"day":1}]}\n```'
    );
    expect(outcome.kind).toBe('unreadable');
    if (outcome.kind !== 'unreadable') return;
    expect(outcome.body).toBe('Here you go.');
    expect(outcome.reason).toBeTruthy();
  });

  test('catches a map with no days at all', () => {
    expect(validateUnitPlan('{"title":"T","days":[]}').ok).toBe(false);
  });

  test('a cell a little over the limit is trimmed at a word, not the whole map lost (Oct 21)', () => {
    const wordy = `${'Students reread the opening and mark every weight '.repeat(5)}then share.`;
    const result = validateUnitPlan(
      JSON.stringify({ title: 'T', days: [{ day: 1, title: 'D', objective: wordy, students: 'Read' }] })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const objective = result.unit.days[0]!.objective;
    expect(objective.length).toBeLessThanOrEqual(220);
    expect(objective.endsWith('…')).toBe(true);
    expect(objective).not.toMatch(/\s…$/);
  });

  test('each day says what students read, and where', () => {
    const result = validateUnitPlan(
      JSON.stringify({ title: 'T', days: [{ day: 1, title: 'D', objective: 'O', students: 'S', assignedReading: 'pp. 1–12, in class' }] })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.unit.days[0]!.reading).toBe('pp. 1–12, in class');
    expect(inlineUnitPlan(block(result.unit))).toContain('| pp. 1–12, in class |');
    expect(buildDayRequest(result.unit, result.unit.days[0]!)).toContain('Reading: pp. 1–12, in class');
  });

  test('a long cell is trimmed, never the whole map lost (types test, Nov 24: the Douglass unit, every day 300 to 470 characters)', () => {
    const long = 'Students read the chapter and mark every claim Douglass makes about reading. '.repeat(8);
    const result = validateUnitPlan(
      JSON.stringify({ title: 'T', days: [{ day: 1, title: 'D', objective: long, students: long }] })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.unit.days[0]!.objective.length).toBeLessThanOrEqual(220);
    // What students do is read for the day's icons and shown whole under Details: it may run to 600.
    expect(result.unit.days[0]!.students.length).toBeLessThanOrEqual(600);
    expect(result.unit.days[0]!.students.length).toBeGreaterThan(400);
  });


  test('says so rather than throwing on malformed JSON', () => {
    const result = validateUnitPlan('{"days": [oops]}');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain('not valid JSON');
  });

  test('tells the model its map never rendered', () => {
    // Replayed history is the only account it has of what it produced; left as
    // JSON, a rejected map reads back as one that shipped.
    const marked = markFailedUnitPlans(
      'Here you go.\n\n```yawp-unit\n{"days":[{"day":1}]}\n```'
    );
    expect(marked).toContain('failed validation');
    expect(marked).not.toContain('"days"');
  });

  test('leaves a good map alone', () => {
    const reply = 'Here you go.\n\n' + block(threeDays);
    expect(markFailedUnitPlans(reply)).toBe(reply);
  });
});

describe('buildDayRequest', () => {
  test('asks for the day in the teacher’s own words', () => {
    const outcome = readUnitPlan(block(threeDays));
    if (outcome.kind !== 'unit') throw new Error('expected a unit');
    const message = buildDayRequest(outcome.unit, outcome.unit.days[1]!);

    // The day the teacher pointed at, not the planner's recollection of it.
    expect(message).toContain('day 2');
    expect(message).toContain('Evidence that earns its place');
    expect(message).toContain('Choose a quote that proves the claim');
    expect(message).toContain('50 minutes');
    // And it stays inside the arc rather than planning the day in a vacuum.
    expect(message).toContain('day 1');
  });

  test('leaves out what the day did not say', () => {
    const outcome = readUnitPlan(
      block({
        title: 'A unit',
        days: [
          { day: 1, title: 'Claims', objective: 'Spot one', students: 'Sort' },
        ],
      })
    );
    if (outcome.kind !== 'unit') throw new Error('expected a unit');
    expect(buildDayRequest(outcome.unit, outcome.unit.days[0]!)).not.toContain(
      'minutes'
    );
  });
});

describe('inlineUnitPlan', () => {
  test('prints the map as a table rather than a code fence', () => {
    const printed = inlineUnitPlan(block(threeDays));
    expect(printed).not.toContain('```');
    expect(printed).toContain('| Day | Lesson | Objective | Students do |');
    expect(printed).toContain('| 1 (50 min) | What a claim is |');
    expect(printed).toContain('**Ends with:**');
  });

  test('fills the check column when a day has none', () => {
    const printed = inlineUnitPlan(block(threeDays));
    // Day 3 has no check; an empty cell would silently read as "no check
    // needed" rather than "nothing was written here".
    expect(printed).toContain('| — |');
  });

  test('leaves a reply with no map alone', () => {
    const reply = '## Warm-up\n\nFour minutes.';
    expect(inlineUnitPlan(reply)).toBe(reply);
  });
});

describe('buildUnitContext', () => {
  const outcome = readUnitPlan(block(threeDays));
  if (outcome.kind !== 'unit') throw new Error('expected a unit');
  const { unit } = outcome;

  test('gives a middle day both neighbours', () => {
    const context = buildUnitContext(unit, 2);
    expect(context).not.toBeNull();
    expect(context!.day.title).toBe('Evidence that earns its place');
    expect(context!.previous?.title).toBe('What a claim is');
    expect(context!.next?.title).toBe('Putting it together');
    expect(context!.totalDays).toBe(3);
    expect(context!.endsWith).toBe(
      'A single analysis paragraph on a passage they choose'
    );
  });

  test('day one has no day before it', () => {
    const context = buildUnitContext(unit, 1);
    expect(context!.previous).toBeNull();
    expect(context!.next?.title).toBe('Evidence that earns its place');
  });

  test('the last day has no day after it', () => {
    const context = buildUnitContext(unit, 3);
    expect(context!.next).toBeNull();
    expect(context!.previous?.title).toBe('Evidence that earns its place');
  });

  test('a day outside the unit gets no context rather than a guess', () => {
    expect(buildUnitContext(unit, 9)).toBeNull();
  });
});

test('a unit says what it is built for, and every day built from it carries it (Nov 26)', () => {
  const outcome = readUnitPlan('```yawp-unit\n' + JSON.stringify({ title: 'Antigone', purpose: 'Leave with: a claim about when the law should be defied · mostly writing', days: [{ day: 1, title: 'Thebes', objective: 'o', students: 's' }] }) + '\n```');
  expect(outcome.kind).toBe('unit');
  if (outcome.kind !== 'unit') return;
  expect(outcome.unit.builtFor).toBe('Leave with: a claim about when the law should be defied · mostly writing');
  expect(buildDayRequest(outcome.unit, outcome.unit.days[0]!)).toContain('The unit is built for: Leave with: a claim about when the law should be defied');
});

describe('a unit map\'s rubric (S8: built backward, every criterion taught before it is graded; Nov 29)', () => {
  const map = (rubric: unknown) => JSON.stringify({ title: 'Of Mice and Men', days: [{ day: 1, title: 'Open', objective: 'o', students: 's' }], rubric });

  test('reads criteria with the day each is taught, and bare lines as criteria', () => {
    const read = validateUnitPlan(map([{ criterion: 'An arguable claim', taughtOn: 9 }, 'Quotations woven into your sentences', { skill: 'A counterclaim answered', day: '11' }]));
    expect(read.ok && read.unit.rubric).toEqual([
      { criterion: 'An arguable claim', taughtOn: 9 },
      { criterion: 'Quotations woven into your sentences' },
      { criterion: 'A counterclaim answered', taughtOn: 11 },
    ]);
  });

  test('never costs the map: a rubric it cannot read is left off', () => {
    const read = validateUnitPlan(map('a rubric in prose'));
    expect(read.ok).toBe(true);
    expect(read.ok && read.unit.rubric).toBeUndefined();
  });
});

describe('a map with a quotation mark inside a string still builds (poetry unit, Nov 30)', () => {
  const reply = readFileSync(join(import.meta.dir, 'fixtures/reply-poetry-unit-nov-30.md'), 'utf8');
  const json = /```yawp-unit\n([\s\S]*?)```/.exec(reply)![1]!;

  test('the map reads, with the title as written', () => {
    expect(() => JSON.parse(json)).toThrow();
    const read = validateUnitPlan(json);
    expect(read.ok).toBe(true);
    expect(read.ok && read.unit.days.find((day) => day.day === 4)!.reading).toContain(`'"Out, Out—"' (1916)`);
  });

  test('the reply is rewritten with readable JSON; a readable one is left as it is', () => {
    const fixed = withReadableUnitJson(reply);
    expect(() => JSON.parse(/```yawp-unit\n([\s\S]*?)```/.exec(fixed)![1]!)).not.toThrow();
    expect(withReadableUnitJson(fixed)).toBe(fixed);
  });

  test('escapes only what does not end a string', () => {
    expect(JSON.parse(withStrayQuotesEscaped('{"a": "say "hi" now", "b": ["x"]}'))).toEqual({ a: 'say "hi" now', b: ['x'] });
  });
});
