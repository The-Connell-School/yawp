import { describe, expect, test } from 'bun:test';
import {
  parsePromptConfig,
  parseRubric,
  parseScoringScale,
} from '~/domain/assignment-types/assignment-type-rubric.shared';
import {
  DEMO_FIVE_PARAGRAPH_PROMPT_CONFIG,
  DEMO_FIVE_PARAGRAPH_RUBRIC,
  DEMO_FIVE_PARAGRAPH_SCORING_SCALE,
} from './demo-five-paragraph-rubric';

describe("demo 5-Paragraph Essay rubric (production's)", () => {
  test('four categories worth 20, 35, 25, and 20 points', () => {
    const rubric = parseRubric(DEMO_FIVE_PARAGRAPH_RUBRIC);
    expect(rubric.categories.map((c) => [c.label, c.weight])).toEqual([
      ['Thesis and Focus', 0.2],
      ['Support and Explanation', 0.35],
      ['Organization', 0.25],
      ['Conventions', 0.2],
    ]);
    const total = rubric.categories.reduce((sum, c) => sum + c.weight, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  test('every category keeps its four levels through parsing', () => {
    for (const category of parseRubric(DEMO_FIVE_PARAGRAPH_RUBRIC).categories) {
      expect(category.bands?.map((b) => [b.label, b.min, b.max])).toEqual([
        ['Not present', 0, 69],
        ['Needs more', 70, 79],
        ['Good', 80, 89],
        ['Excellent', 90, 100],
      ]);
    }
  });

  test('only Conventions marks grammar', () => {
    const marked = parseRubric(DEMO_FIVE_PARAGRAPH_RUBRIC)
      .categories.filter((c) => c.grammarHighlighting)
      .map((c) => c.label);
    expect(marked).toEqual(['Conventions']);
  });

  test('scored out of 100 with its own grading instructions', () => {
    const scale = parseScoringScale(DEMO_FIVE_PARAGRAPH_SCORING_SCALE);
    expect([scale.type, scale.minScore, scale.maxScore]).toEqual(['weighted_percent', 0, 100]);
    const config = parsePromptConfig(DEMO_FIVE_PARAGRAPH_PROMPT_CONFIG);
    const instructions = JSON.stringify(config);
    // The universal block (Baking Show tone) heads the type's own instructions.
    expect(instructions).toContain('UNIVERSAL GRADING ASSISTANT INSTRUCTIONS');
    expect(instructions).toContain('Great British Baking Show');
    expect(instructions.indexOf('UNIVERSAL GRADING')).toBeLessThan(
      instructions.indexOf('5-PARAGRAPH ESSAY: ASSIGNMENT INSTRUCTIONS')
    );
    expect(instructions).toContain('middle school student, grades 6 to 8');
    // Brian, Dec 14: an 8th grade start that scales; wording never moves the score.
    expect(instructions).toContain('READING LEVEL.');
    expect(instructions).toContain('8th grade reading level');
    expect(instructions).not.toContain('6th grade reading level');
    expect(instructions).toContain('never the standard, the rubric, or the score');
  });
});
