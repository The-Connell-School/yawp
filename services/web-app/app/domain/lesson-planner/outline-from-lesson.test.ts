import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { outlineFromLesson } from './outline-from-lesson';
import { readUnitPlan } from './unit-plan';

const reply = readFileSync(join(import.meta.dir, 'fixtures/reply-gatsby-progressive-dec-1.md'), 'utf8');
const sketch = {
  title: 'Close Reading Nick Carraway as Narrator',
  summary: 'Students annotate Nick’s opening passages.',
  unit: false,
  steps: [
    { title: 'Quick write: Who do you trust to tell a story?', minutes: 5 },
    { title: 'Mini-lesson: narrator, diction, and tone', minutes: 7 },
  ],
};

describe('outlineFromLesson', () => {
  test('takes the lesson’s own title and steps, with their minutes', () => {
    const outline = outlineFromLesson(sketch, reply);
    expect(outline.title).toBe('Close Reading: The Opening of The Great Gatsby, Chapter 1');
    expect(outline.summary).toBe(sketch.summary);
    expect(outline.steps[0]).toEqual({ title: 'Class starter', minutes: 5 });
    expect(outline.steps.map((step) => step.title)).toContain('Close reading: What is Nick doing?');
    expect(outline.steps.at(-1)).toEqual({ title: 'Exit ticket', minutes: 5 });
  });

  test('a unit takes the unit map’s own days, however many the sketch guessed', () => {
    const unitReply = readFileSync(join(import.meta.dir, 'fixtures/reply-douglass-unit-dec-1.md'), 'utf8');
    const unit = readUnitPlan(unitReply);
    if (unit.kind !== 'unit') throw new Error('fixture is not a unit');
    const outline = outlineFromLesson({ ...sketch, unit: true, steps: Array.from({ length: 14 }, (_, i) => ({ title: `Guess ${i + 1}` })) }, unitReply);
    expect(outline.unit).toBe(true);
    expect(outline.title).toBe(unit.unit.title);
    expect(outline.steps).toEqual(unit.unit.days.map((day) => ({ title: day.title })));
  });

  test('keeps the sketch for a reply without steps', () => {
    expect(outlineFromLesson({ ...sketch, unit: true }, 'Which class is this for?')).toEqual({ ...sketch, unit: true });
    expect(outlineFromLesson(sketch, 'Which class is this for?')).toEqual(sketch);
  });

  test('the title never shows the planner’s tags or the period (Kevin, Dec 3)', () => {
    const reply = [
      '# "Prayer Before Birth" — Who Is Speaking? (50 min) {type: context}',
      '',
      '## Opening question (5 min) {type: class_starter}',
      'What would an unborn child fear?',
      '',
      '## Close read — annotated (15 min) {type: activity}',
      'Read it twice.',
    ].join('\n');
    const outline = outlineFromLesson(sketch, reply);
    expect(outline.title).toBe('"Prayer Before Birth" — Who Is Speaking?');
  });
});
