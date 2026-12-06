import { describe, expect, test } from 'bun:test';
import { stripPlanPreamble } from './plan-framing';

describe("stripPlanPreamble (Brian's run 3, item 3)", () => {
  test('drops the model’s opener above the plan', () => {
    expect(stripPlanPreamble("I have everything I need. Here's the plan.\n\n# Day One\n\n## Hook")).toBe(
      '# Day One\n\n## Hook'
    );
    expect(stripPlanPreamble('Perfect — that helps.\nHere’s your lesson:\n\n## Hook')).toBe('## Hook');
  });

  test('leaves real opening prose alone', () => {
    const text = 'Students meet O’Brien through the things they carry.\n\n## Hook';
    expect(stripPlanPreamble(text)).toBe(text);
  });
});

describe('stripPlanPreamble: no narration of the planner’s own shopping (Kevin, Dec 6)', () => {
  test('drops what the planner checked and what it is about to do, and the rule after it', () => {
    const text =
      "The class starter is already specified by the teacher, and the Lounge holds nothing for this novel's context. I'll build the full lesson.\n\n---\n\n# Fahrenheit 451 — Day 1\n\n## Class starter";
    expect(stripPlanPreamble(text)).toBe('# Fahrenheit 451 — Day 1\n\n## Class starter');
  });

  test('any one of those lines is narration on its own', () => {
    for (const line of [
      "The Teacher's Lounge has nothing on Bradbury, so I wrote the context myself.",
      'Nothing in the Lounge fits this novel.',
      "I'll build the full lesson around that.",
      'The class starter was already chosen by you.',
    ]) {
      expect(stripPlanPreamble(`${line}\n\n## Hook`)).toBe('## Hook');
    }
  });

  test('a lead-in that is about the students stays', () => {
    const text = 'Students meet Montag at the moment he starts to doubt.\n\n## Hook';
    expect(stripPlanPreamble(text)).toBe(text);
  });
});

test('a lead-in that names a library in the story stays (Dec 6)', () => {
  const text = 'Montag finds that the library he was raised to fear has answers.\n\n## Hook';
  expect(stripPlanPreamble(text)).toBe(text);
});
