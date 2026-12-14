import { describe, expect, test } from 'bun:test';

import { rubricScaleGradeFields } from '~/domain/grading/recorded-grade';
import { defaultPointValueForNewAssignment } from '~/domain/assignments/new-assignment-defaults';
import {
  AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_SYNTHESIS_PROMPT_CONFIG,
  AP_LANG_SYNTHESIS_RUBRIC,
  AP_LANG_SYNTHESIS_SCORING_SCALE,
} from './ap-lang-synthesis-assignment-type';
import { parseAssignmentTypeRubricConfig } from './assignment-type-rubric-config';
import { getCategoryScoreBounds } from './rubric-category-options';
import { AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND as SEEDED_KIND } from '../../../../../packages/prisma/scripts/ap-lang-synthesis-assignment-type-data';

describe('AP Lang Synthesis default rubric', () => {
  test('uses the kind the migration seeds', () => {
    expect(AP_LANG_SYNTHESIS_ASSIGNMENT_TYPE_KIND).toBe(SEEDED_KIND);
  });

  test('scores the three College Board rows: 0-1, 0-4, 0-1', () => {
    expect(
      AP_LANG_SYNTHESIS_RUBRIC.categories.map((c) => [
        c.label,
        getCategoryScoreBounds(c),
      ])
    ).toEqual([
      ['Thesis', { min: 0, max: 1 }],
      ['Evidence and Commentary', { min: 0, max: 4 }],
      ['Sophistication', { min: 0, max: 1 }],
    ]);
  });

  test('marks up no grammar: the AP rubric takes nothing off for errors', () => {
    for (const category of AP_LANG_SYNTHESIS_RUBRIC.categories) {
      expect(category.grammarHighlighting).toBe(false);
    }
  });

  test('a type with no rubric of its own grades with the AP default', () => {
    const config = parseAssignmentTypeRubricConfig({
      assignmentTypeKind: 'ap_lang_synthesis',
      rubricJson: null,
    });
    expect(config.source).toBe('ap-lang-synthesis-default');
    expect(config.defaultLabel).toBe('AP Lang Synthesis');
    expect(config.scoringScale).toEqual(AP_LANG_SYNTHESIS_SCORING_SCALE);
    expect(config.rubric.categories.map((c) => c.key)).toEqual([
      'thesis',
      'evidence_and_commentary',
      'sophistication',
    ]);
    expect(config.promptConfig.gradingInstructions).toBe(
      AP_LANG_SYNTHESIS_PROMPT_CONFIG.gradingInstructions
    );
  });

  test('the score is the sum of the rows, out of 6, with no percent or letter', () => {
    expect(
      rubricScaleGradeFields({
        categories: [{ score: 1 }, { score: 3 }, { score: 1 }],
        scoringType: AP_LANG_SYNTHESIS_SCORING_SCALE.type,
        maxScore: AP_LANG_SYNTHESIS_SCORING_SCALE.maxScore,
      })
    ).toEqual({
      overallScore: 5,
      score: '5/6',
      numericPercentage: null,
      letterGrade: null,
    });
  });

  test('new AP Lang assignments open at 6 points', () => {
    expect(
      defaultPointValueForNewAssignment({ kind: 'ap_lang_synthesis' })
    ).toBe(6);
  });

  test('the grading instructions are one standard, with no score-frequency lines', () => {
    const text = AP_LANG_SYNTHESIS_PROMPT_CONFIG.gradingInstructions ?? '';
    expect(text).toContain('ROW A: THESIS');
    expect(text).toContain('ROW B: EVIDENCE AND COMMENTARY');
    expect(text).toContain('ROW C: SOPHISTICATION');
    expect(text).toContain('no Beginner, Intermediate, or Advanced levels');
    expect(text).not.toMatch(/6 is (rare|possible)/i);
    expect(text).not.toContain('—');
  });
});
