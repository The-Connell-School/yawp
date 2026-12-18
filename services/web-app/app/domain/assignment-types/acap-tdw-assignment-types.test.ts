import { describe, expect, test } from 'bun:test';
import { ACAP_TDW_TYPES } from '../../../../../packages/prisma/scripts/acap-tdw/assignment-types';
import { computeWeightedBandPercentage, formatPointGrade } from '~/domain/grading/gradeMath';
import { assignmentTypeUsesStandardGrading } from '~/domain/grading/standard-grading';
import { UNIVERSAL_GRADING_ASSISTANT_HEADER } from '~/domain/grading/universal-grading-assistant-block';
import { defaultPointValueForNewAssignment } from '~/domain/assignments/new-assignment-defaults';
import { parseAssignmentTypeRubricConfig } from './assignment-type-rubric-config';
import { ACAP_TDW_ASSIGNMENT_TYPE_KINDS } from './acap-tdw-kinds';

const configFor = (kind: string) => parseAssignmentTypeRubricConfig({ assignmentTypeKind: kind });

describe('ACAP TDW grading', () => {
  test('the kind list matches the seeded types', () => {
    expect([...ACAP_TDW_ASSIGNMENT_TYPE_KINDS] as string[]).toEqual(ACAP_TDW_TYPES.map((t) => t.kind));
  });

  test('every ACAP kind grades on the state 4-4-2 rubric, whole score points, numbers only', () => {
    for (const kind of ACAP_TDW_ASSIGNMENT_TYPE_KINDS) {
      const config = configFor(kind);
      expect(config.source).toBe('acap-tdw-default');
      const categories = config.rubric.categories;
      expect(categories.map((c) => c.bands!.map((b) => b.max))).toEqual([
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3, 4],
        [0, 1, 2],
      ]);
      for (const category of categories) {
        for (const band of category.bands!) {
          expect(band.min).toBe(band.max);
          expect(band.label).toBe(String(band.max));
          expect(band.description.length).toBeGreaterThan(20);
        }
      }
      expect(categories.map((c) => c.weight)).toEqual([0.4, 0.4, 0.2]);
      expect(categories.map((c) => c.grammarHighlighting)).toEqual([false, false, true]);
    }
  });

  test('narrative scores Development/Elaboration; the others score Evidence/Elaboration', () => {
    expect(configFor('acap_tdw_narrative').rubric.categories[1]!.label).toBe('Development/Elaboration');
    expect(configFor('acap_practice_narrative').rubric.categories[1]!.label).toBe('Development/Elaboration');
    expect(configFor('acap_tdw_informative').rubric.categories[1]!.label).toBe('Evidence/Elaboration');
  });

  test('the total is the raw score out of 10 for every combination of score points', () => {
    const categories = configFor('acap_tdw_argument_g8').rubric.categories;
    for (let a = 0; a <= 4; a += 1) {
      for (let b = 0; b <= 4; b += 1) {
        for (let c = 0; c <= 2; c += 1) {
          const scores = {
            [categories[0]!.key]: { score: a },
            [categories[1]!.key]: { score: b },
            [categories[2]!.key]: { score: c },
          };
          const percent = computeWeightedBandPercentage(scores, categories);
          expect(formatPointGrade(percent, 10)).toBe(`${a + b + c} / 10`);
        }
      }
    }
  });

  test('the Grading Assistant opens with the universal block, then reads the passage in the prompt', () => {
    for (const kind of ACAP_TDW_ASSIGNMENT_TYPE_KINDS) {
      const text = configFor(kind).promptConfig.gradingInstructions ?? '';
      expect(text.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toBe(true);
      expect(text.split(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toHaveLength(2);
      expect(text).toContain('You also see the assignment prompt');
      expect(text).toContain('Start at about a 6th to 7th grade reading level');
      expect(text).toContain('THE RUBRIC, IN THE STATE\'S WORDS.');
    }
  });

  test('each argument grade grades as its own grade; practice tests grade like their scaffolded type', () => {
    const ga = (kind: string) => configFor(kind).promptConfig.gradingInstructions ?? '';
    expect(ga('acap_tdw_argument_g6')).toContain('ARGUMENT, GRADE 6.');
    expect(ga('acap_tdw_argument_g8')).toContain('grade 8');
    for (const key of ['argument_g6', 'argument_g7', 'argument_g8', 'informative', 'narrative']) {
      expect(configFor(`acap_practice_${key}`).rubric).toEqual(configFor(`acap_tdw_${key}`).rubric);
      expect(ga(`acap_practice_${key}`)).toBe(ga(`acap_tdw_${key}`));
    }
  });

  test('new ACAP assignments open at 10 points and grade at one standard level', () => {
    for (const kind of ACAP_TDW_ASSIGNMENT_TYPE_KINDS) {
      expect(defaultPointValueForNewAssignment({ kind })).toBe(10);
      expect(assignmentTypeUsesStandardGrading({ kind })).toBe(true);
    }
  });
});
