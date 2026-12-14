import { describe, expect, test } from 'bun:test';
import { AP_LANG_ARGUMENT_PROMPTS, apLangArgumentPromptText } from './argument-prompts';

describe('AP Lang Argument prompt library', () => {
  test('has at least ten prompts with unique ids and titles', () => {
    expect(AP_LANG_ARGUMENT_PROMPTS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(AP_LANG_ARGUMENT_PROMPTS.map((p) => p.id)).size).toBe(
      AP_LANG_ARGUMENT_PROMPTS.length
    );
    expect(new Set(AP_LANG_ARGUMENT_PROMPTS.map((p) => p.title)).size).toBe(
      AP_LANG_ARGUMENT_PROMPTS.length
    );
  });

  test('every prompt asks the exam question', () => {
    for (const prompt of AP_LANG_ARGUMENT_PROMPTS) {
      expect(prompt.task).toMatch(/^Write an essay that argues your position on /);
    }
  });

  test('the prompt text has the context, the task, and the directions, with no em dashes', () => {
    for (const prompt of AP_LANG_ARGUMENT_PROMPTS) {
      const text = apLangArgumentPromptText(prompt);
      expect(text.startsWith(prompt.context)).toBe(true);
      expect(text).toContain(prompt.task);
      expect(text).toContain('defensible position');
      expect(text).not.toContain('—');
    }
  });
});
