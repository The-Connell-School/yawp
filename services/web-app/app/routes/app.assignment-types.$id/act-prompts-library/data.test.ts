import { describe, expect, test } from 'bun:test';
import { actPromptText, type ActPrompt } from './data';
import promptsRaw from './prompts.json';

const prompts = promptsRaw as ActPrompt[];

describe('ACT Writing prompt library', () => {
  test('has ten prompts with stable, unique ACT-NNN ids', () => {
    expect(prompts.length).toBeGreaterThanOrEqual(10);
    const ids = prompts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^ACT-\d{3}$/);
  });

  test('every prompt has an issue and exactly three perspectives, like the test', () => {
    for (const p of prompts) {
      expect({ id: p.id, count: p.perspectives.length }).toEqual({ id: p.id, count: 3 });
      expect(p.issue.length).toBeGreaterThan(200);
      expect(p.issue.length).toBeLessThan(700);
      for (const perspective of p.perspectives) {
        expect(perspective.length).toBeGreaterThan(60);
        expect(perspective.length).toBeLessThan(300);
      }
      expect(p.essayTopic).not.toMatch(/[.]$/);
    }
  });

  test('uses no em dashes (house style)', () => {
    expect(JSON.stringify(prompts)).not.toContain('—');
  });

  test('the assignment text carries the issue, all three perspectives, and the essay task', () => {
    const text = actPromptText(prompts[0]!);
    expect(text.startsWith(prompts[0]!.issue)).toBe(true);
    expect(text).toContain(prompts[0]!.issue);
    expect(text).toContain('Perspective One: ');
    expect(text).toContain('Perspective Two: ');
    expect(text).toContain('Perspective Three: ');
    expect(text).toContain(
      `Essay Task: Write a unified, coherent essay about ${prompts[0]!.essayTopic}.`
    );
    expect(text).toContain('at least one other perspective');
    expect(text).toContain('standard written English');
  });
});
