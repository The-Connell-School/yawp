import { describe, expect, test } from 'bun:test';

import { rubricScaleGradeFields } from '~/domain/grading/recorded-grade';
import {
  ACT_WRITING_ASSIGNMENT_TYPE_KIND,
  ACT_WRITING_PROMPT_CONFIG,
  ACT_WRITING_RUBRIC,
  ACT_WRITING_SCORING_SCALE,
} from './act-writing-assignment-type';
import { parseAssignmentTypeRubricConfig } from './assignment-type-rubric-config';
import { buildResolvedAssignmentTypeGradingConfig } from './assignment-type-grading-config.server';

/**
 * The ACT Writing Section type never had a rubric of its own, so the Grading
 * Assistant fell back to the Thesis-Driven Essay rubric and a percent. Its
 * homepage promises the ACT rubric. These pin the ACT default it gets instead.
 */
describe('ACT Writing default rubric', () => {
  test('uses the kind the platform already treats as the ACT type', () => {
    expect(ACT_WRITING_ASSIGNMENT_TYPE_KIND).toBe('act_writing');
  });

  test('scores the four ACT domains, 1 to 6 each, equally weighted', () => {
    expect(ACT_WRITING_RUBRIC.categories.map((c) => c.label)).toEqual([
      'Ideas and Analysis',
      'Development and Support',
      'Organization',
      'Language Use and Conventions',
    ]);
    for (const category of ACT_WRITING_RUBRIC.categories) {
      expect(category.weight).toBe(0.25);
      expect(category.description.trim().length).toBeGreaterThan(40);
    }
    expect(ACT_WRITING_SCORING_SCALE).toMatchObject({
      type: 'act_writing_2_12',
      minScore: 1,
      maxScore: 6,
      compositeMin: 2,
      compositeMax: 12,
    });
  });

  test('an ACT type with no rubric of its own grades with the ACT default', () => {
    const config = parseAssignmentTypeRubricConfig({
      assignmentTypeKind: 'act_writing',
      rubricJson: { categories: [] },
      scoringScaleJson: { type: 'weighted_1_5', minScore: 1, maxScore: 6 },
      gradingPromptConfigJson: {},
    });
    expect(config.source).toBe('act-writing-default');
    expect(config.defaultLabel).toBe('ACT Writing');
    expect(config.scoringScale.type).toBe('act_writing_2_12');
    expect(config.rubric.categories.map((c) => c.key)).toEqual([
      'ideas_and_analysis',
      'development_and_support',
      'organization',
      'language_use_and_conventions',
    ]);
    expect(config.promptConfig.gradingInstructions).toBe(
      ACT_WRITING_PROMPT_CONFIG.gradingInstructions
    );
  });

  test('an ACT type that saved its own rubric keeps it', () => {
    const config = parseAssignmentTypeRubricConfig({
      assignmentTypeKind: 'act_writing',
      rubricJson: {
        categories: [
          {
            key: 'own',
            label: 'Own',
            description: 'A rubric an admin wrote.',
            weight: 1,
          },
        ],
      },
    });
    expect(config.source).toBe('assignment-type');
    expect(config.rubric.categories.map((c) => c.key)).toEqual(['own']);
  });

  test('a type with no kind still falls back to the thesis default', () => {
    const config = parseAssignmentTypeRubricConfig({ rubricJson: { categories: [] } });
    expect(config.source).toBe('thesis-default');
  });

  test('four domain scores become the 2 to 12 Writing score the ACT reports', () => {
    const grade = rubricScaleGradeFields({
      categories: [{ score: 4 }, { score: 4 }, { score: 3 }, { score: 3 }],
      scoringType: ACT_WRITING_SCORING_SCALE.type,
      maxScore: ACT_WRITING_SCORING_SCALE.maxScore,
    });
    expect(grade).toMatchObject({ overallScore: 7, score: '7/12' });
  });

  test('the grading instructions describe the real test and follow the house style', () => {
    const text = ACT_WRITING_PROMPT_CONFIG.gradingInstructions ?? '';
    expect(text).toContain('40 minutes');
    expect(text).toContain('three perspectives');
    expect(text).toContain('2 to 12');
    expect(text).not.toContain('—');
    for (const category of ACT_WRITING_RUBRIC.categories) {
      expect(text).toContain(category.label.toUpperCase());
      expect(category.description).not.toContain('—');
    }
  });
});

describe('ACT title fallback (Dec 10, 2026)', () => {
  test('a kindless type titled ACT Writing grades with the ACT rubric', () => {
    const { effectiveActWritingKind, isActWritingTitle } = require('./act-writing-assignment-type');
    expect(isActWritingTitle('ACT Writing Section ')).toBe(true);
    expect(isActWritingTitle('Thesis-Driven Essay')).toBe(false);
    expect(effectiveActWritingKind(null, 'ACT Writing Section ')).toBe('act_writing');
    expect(effectiveActWritingKind(null, 'Thesis-Driven Essay')).toBeNull();
    expect(effectiveActWritingKind('thesis', 'ACT Writing Section')).toBe('act_writing');
    expect(effectiveActWritingKind('daily_pages', 'Short Response')).toBe('daily_pages');
    const config = buildResolvedAssignmentTypeGradingConfig({
      assignmentTypeId: 'act-prod',
      assignmentTypeKind: null,
      assignmentTypeTitle: 'ACT Writing Section ',
      row: null,
    });
    expect(config.rubricCategories.map((c) => c.key)).toEqual([
      'ideas_and_analysis',
      'development_and_support',
      'organization',
      'language_use_and_conventions',
    ]);
  });
});
