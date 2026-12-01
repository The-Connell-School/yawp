import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { outlineFromLesson } from './outline-from-lesson';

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

  test('keeps the sketch for a unit, or a reply without steps', () => {
    expect(outlineFromLesson({ ...sketch, unit: true }, reply)).toEqual({ ...sketch, unit: true });
    expect(outlineFromLesson(sketch, 'Which class is this for?')).toEqual(sketch);
  });
});
