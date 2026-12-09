import { describe, expect, test } from 'bun:test';
import { computeWeightedBandPercentage } from '~/domain/grading/gradeMath';
import {
  ACAP_TDW_KIND,
  ACAP_TDW_MODES,
  ACAP_TDW_PROMPT_CONFIG,
  ACAP_TDW_RUBRICS,
  acapTdwModeForKind,
} from './acap-tdw-rubrics';
import { getCategoryScoreBounds } from './rubric-category-options';

describe('ACAP TDW rubrics (state 4-4-2)', () => {
  for (const mode of ACAP_TDW_MODES) {
    const rubric = ACAP_TDW_RUBRICS[mode];

    test(`${mode}: three traits worth 4, 4, and 2 points`, () => {
      expect(rubric.categories.map((c) => getCategoryScoreBounds(c))).toEqual([
        { min: 0, max: 4 },
        { min: 0, max: 4 },
        { min: 0, max: 2 },
      ]);
      const total = rubric.categories.reduce((sum, c) => sum + c.weight, 0);
      expect(total).toBeCloseTo(1);
    });

    test(`${mode}: every score point is its own band with the state's words`, () => {
      for (const category of rubric.categories) {
        for (const band of category.bands ?? []) {
          expect(band.min).toBe(band.max);
          expect(band.description.length).toBeGreaterThan(20);
        }
      }
    });

    test(`${mode}: the weighted grade is the student's points out of 10`, () => {
      const [po, second, conv] = rubric.categories;
      const percent = computeWeightedBandPercentage(
        {
          [po.key]: { score: 3 },
          [second.key]: { score: 4 },
          [conv.key]: { score: 1 },
        },
        rubric.categories
      );
      expect(percent).toBe(80);
      const perfect = computeWeightedBandPercentage(
        {
          [po.key]: { score: 4 },
          [second.key]: { score: 4 },
          [conv.key]: { score: 2 },
        },
        rubric.categories
      );
      expect(perfect).toBe(100);
    });

    test(`${mode}: grading instructions carry the nonscorable rules`, () => {
      const text = ACAP_TDW_PROMPT_CONFIG[mode].gradingInstructions ?? '';
      expect(text).toContain('copied text');
      expect(text).toContain('off-topic');
      expect(text).not.toContain('—');
    });
  }

  test('narrative scores Development/Elaboration; the others Evidence/Elaboration', () => {
    expect(ACAP_TDW_RUBRICS.narrative.categories[1].label).toBe(
      'Development/Elaboration'
    );
    expect(ACAP_TDW_RUBRICS.argument.categories[1].label).toBe(
      'Evidence/Elaboration'
    );
    expect(ACAP_TDW_RUBRICS.informative.categories[1].label).toBe(
      'Evidence/Elaboration'
    );
  });

  test('argument scores opposing claims for grade 7 and counterclaims for grade 8', () => {
    const top = ACAP_TDW_RUBRICS.argument.categories[0].bands?.find(
      (band) => band.min === 4
    );
    expect(top?.description).toContain(
      'Grade 7 also: uses alternate or opposing claims that are effectively acknowledged'
    );
    expect(top?.description).toContain(
      'Grade 8 also: uses counterclaims and reasons that are clearly and effectively presented'
    );
    const text = ACAP_TDW_PROMPT_CONFIG.argument.gradingInstructions ?? '';
    expect(text).toContain('Never lower a grade 6 score for a missing counterclaim');
  });

  test('a 2 in Evidence/Elaboration is "primarily of source summary", as the state says', () => {
    const two = ACAP_TDW_RUBRICS.argument.categories[1].bands?.find(
      (band) => band.min === 2
    );
    expect(two?.description).toContain('may consist primarily of source summary');
  });

  test('maps each kind back to its mode and ignores other kinds', () => {
    for (const mode of ACAP_TDW_MODES) {
      expect(acapTdwModeForKind(ACAP_TDW_KIND[mode])).toBe(mode);
    }
    expect(acapTdwModeForKind('claim_evidence_reasoning')).toBeNull();
    expect(acapTdwModeForKind(null)).toBeNull();
  });
});
