import { describe, expect, test } from 'bun:test';

import { defaultPointValueForNewAssignment } from '~/domain/assignments/new-assignment-defaults';
import { parseRubricDisplaySource } from '~/domain/grading/rubric-display';
import { rubricScaleGradeFields } from '~/domain/grading/recorded-grade';
import { AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND as SEEDED_ARGUMENT_KIND } from '../../../../../packages/prisma/scripts/ap-lang-argument-assignment-type-data';
import { AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND as SEEDED_RA_KIND } from '../../../../../packages/prisma/scripts/ap-lang-rhetorical-analysis-assignment-type-data';
import {
  AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND,
  AP_LANG_ARGUMENT_PROMPT_CONFIG,
  AP_LANG_ARGUMENT_RUBRIC,
  AP_LANG_ASSIGNMENT_TYPE_KINDS,
  AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND,
  AP_LANG_RHETORICAL_ANALYSIS_PROMPT_CONFIG,
  AP_LANG_RHETORICAL_ANALYSIS_RUBRIC,
  isApLangAssignmentTypeKind,
} from './ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { parseAssignmentTypeRubricConfig } from './assignment-type-rubric-config';
import { getCategoryScoreBounds } from './rubric-category-options';

const cases = [
  {
    kind: AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND,
    seededKind: SEEDED_RA_KIND,
    rubric: AP_LANG_RHETORICAL_ANALYSIS_RUBRIC,
    promptConfig: AP_LANG_RHETORICAL_ANALYSIS_PROMPT_CONFIG,
    source: 'ap-lang-rhetorical-analysis-default',
    label: 'AP Lang Rhetorical Analysis',
  },
  {
    kind: AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND,
    seededKind: SEEDED_ARGUMENT_KIND,
    rubric: AP_LANG_ARGUMENT_RUBRIC,
    promptConfig: AP_LANG_ARGUMENT_PROMPT_CONFIG,
    source: 'ap-lang-argument-default',
    label: 'AP Lang Argument',
  },
];

for (const c of cases) {
  describe(`${c.label} default rubric`, () => {
    test('uses the kind the migration seeds', () => {
      expect(c.kind).toBe(c.seededKind);
    });

    test('scores the three College Board rows: 0-1, 0-4, 0-1, with no grammar markup', () => {
      expect(
        c.rubric.categories.map((cat) => [cat.label, getCategoryScoreBounds(cat)])
      ).toEqual([
        ['Thesis', { min: 0, max: 1 }],
        ['Evidence and Commentary', { min: 0, max: 4 }],
        ['Sophistication', { min: 0, max: 1 }],
      ]);
      for (const cat of c.rubric.categories) {
        expect(cat.grammarHighlighting).toBe(false);
      }
    });

    test('a type with no rubric of its own grades with the AP default, out of 6', () => {
      const config = parseAssignmentTypeRubricConfig({
        assignmentTypeKind: c.kind,
        rubricJson: null,
      });
      expect(config.source).toBe(c.source as never);
      expect(config.defaultLabel).toBe(c.label);
      expect(config.promptConfig.gradingInstructions).toBe(
        c.promptConfig.gradingInstructions
      );
      expect(parseRubricDisplaySource(c.source)).toBe(c.source as never);
      expect(
        rubricScaleGradeFields({
          categories: [{ score: 1 }, { score: 4 }, { score: 1 }],
          scoringType: config.scoringScale.type,
          maxScore: config.scoringScale.maxScore,
        })
      ).toEqual({
        overallScore: 6,
        score: '6/6',
        numericPercentage: null,
        letterGrade: null,
      });
    });

    test('new assignments open at 6 points', () => {
      expect(defaultPointValueForNewAssignment({ kind: c.kind })).toBe(6);
    });

    test('the grading instructions are one standard, with no score-frequency lines', () => {
      const text = c.promptConfig.gradingInstructions ?? '';
      expect(text).toContain('ROW A: THESIS');
      expect(text).toContain('ROW B: EVIDENCE AND COMMENTARY');
      expect(text).toContain('ROW C: SOPHISTICATION');
      expect(text).toContain('no Beginner, Intermediate, or Advanced levels');
      expect(text).toContain("Give each score when the essay meets that score's description.");
      expect(text).not.toMatch(/6 is (rare|possible)/i);
      expect(text).not.toContain('—');
    });
  });
}

test('the three AP Lang kinds, in teacher order', () => {
  expect(AP_LANG_ASSIGNMENT_TYPE_KINDS).toEqual([
    'ap_lang_synthesis',
    'ap_lang_rhetorical_analysis',
    'ap_lang_argument',
  ]);
  expect(isApLangAssignmentTypeKind('ap_lang_argument')).toBe(true);
  expect(isApLangAssignmentTypeKind('act_writing')).toBe(false);
  expect(isApLangAssignmentTypeKind(null)).toBe(false);
});
