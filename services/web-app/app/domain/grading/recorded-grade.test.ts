import { describe, expect, test } from 'bun:test';
import {
  hasRecordedGrade,
  rubricScaleGradeFields,
  rubricScaleGradeFieldsFromScores,
} from './recorded-grade';

describe('hasRecordedGrade', () => {
  test('an ungraded submission has no recorded grade', () => {
    expect(
      hasRecordedGrade({
        numericPercentage: null,
        overallScore: null,
        score: null,
      })
    ).toBe(false);
  });

  test('a percentage scale records its grade as a percentage', () => {
    expect(hasRecordedGrade({ numericPercentage: 84 })).toBe(true);
  });

  test('a points scale records its grade without any percentage', () => {
    // Daily Pages: "2/3" and overallScore 2, numericPercentage deliberately
    // null. This is the case every `numericPercentage != null` check missed.
    expect(
      hasRecordedGrade({
        numericPercentage: null,
        overallScore: 2,
        score: '2/3',
      })
    ).toBe(true);
  });

  test('a zero overall score is a recorded grade, not a blank', () => {
    expect(
      hasRecordedGrade({ numericPercentage: null, overallScore: 0, score: '0/3' })
    ).toBe(true);
  });

  test('a zero percentage is a recorded grade, not a blank', () => {
    expect(hasRecordedGrade({ numericPercentage: 0 })).toBe(true);
  });

  test('an empty score string is not a recorded grade', () => {
    expect(hasRecordedGrade({ score: '   ' })).toBe(false);
  });
});

describe('rubricScaleGradeFields', () => {
  test('reports raw points on the points scale', () => {
    expect(
      rubricScaleGradeFields({
        categories: [{ score: 3 }],
        scoringType: 'points_scale',
        maxScore: 3,
      })
    ).toMatchObject({
      overallScore: 3,
      score: '3/3',
      numericPercentage: null,
      letterGrade: null,
    });
  });

  // The admin editor's "Rubric points" option writes `rubric_points` while
  // Daily Pages writes `points_scale`. Only the latter used to be recognised,
  // so a rubric configured through the editor recorded no overall grade.
  test('treats the editor\'s rubric_points as the same raw-points scale', () => {
    expect(
      rubricScaleGradeFields({
        categories: [{ score: 2 }, { score: 3 }],
        scoringType: 'rubric_points',
        maxScore: 3,
      })
    ).toMatchObject({
      overallScore: 3,
      score: '3/3',
      numericPercentage: null,
      letterGrade: null,
    });
  });

  test('reports an ACT composite on the ACT scale', () => {
    expect(
      rubricScaleGradeFields({
        categories: [{ score: 4 }, { score: 5 }],
        scoringType: 'act_writing_2_12',
        maxScore: 6,
      })
    ).toMatchObject({ overallScore: 9, score: '9/12' });
  });

  test('leaves percentage scales to the weighted percentage', () => {
    expect(
      rubricScaleGradeFields({
        categories: [{ score: 4 }],
        scoringType: 'weighted_1_5',
        maxScore: 5,
      })
    ).toBeNull();
  });

  test('produces nothing from no categories', () => {
    expect(
      rubricScaleGradeFields({
        categories: [],
        scoringType: 'points_scale',
        maxScore: 3,
      })
    ).toBeNull();
  });
});

describe('rubricScaleGradeFieldsFromScores', () => {
  const dailyPages = {
    categories: [{ key: 'engagement', label: 'Engagement', description: '', weight: 1 }],
    minScore: 0,
    maxScore: 3,
    scoringType: 'points_scale',
  };

  test("a teacher's own score becomes the recorded grade", () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        ...dailyPages,
        rubricScores: { engagement: { score: 1, comment: '' } },
      })
    ).toMatchObject({ overallScore: 1, score: '1/3' });
  });

  test('Absent is a real score of zero, not a blank', () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        ...dailyPages,
        rubricScores: { engagement: { score: 0, comment: '' } },
      })
    ).toMatchObject({ overallScore: 0, score: '0/3' });
  });

  test('an unscored category produces no grade at all', () => {
    // -1 is the not-yet-scored sentinel on a 0-floor scale.
    expect(
      rubricScaleGradeFieldsFromScores({
        ...dailyPages,
        rubricScores: { engagement: { score: -1, comment: '' } },
      })
    ).toBeNull();
  });

  test('a partly scored rubric produces no grade', () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        categories: [
          { key: 'a', label: 'A', description: '', weight: 1 },
          { key: 'b', label: 'B', description: '', weight: 1 },
        ],
        minScore: 1,
        maxScore: 6,
        scoringType: 'act_writing_2_12',
        rubricScores: { a: { score: 4, comment: '' } },
      })
    ).toBeNull();
  });
});

describe('categories with their own point ranges', () => {
  const pointBands = (max: number) =>
    Array.from({ length: max + 1 }, (_, value) => ({
      min: value,
      max: value,
      label: String(value),
      description: '',
    }));
  // ACAP Text-Dependent Writing: 4-4-2, 10 points in all.
  const acapCategories = [
    { key: 'purpose', label: 'Purpose', description: '', weight: 0.4, bands: pointBands(4) },
    { key: 'evidence', label: 'Evidence', description: '', weight: 0.4, bands: pointBands(4) },
    { key: 'conventions', label: 'Conventions', description: '', weight: 0.2, bands: pointBands(2) },
  ];

  test('adds the category scores up out of the sum of their top scores', () => {
    expect(
      rubricScaleGradeFields({
        categories: [
          { score: 4, maxScore: 4 },
          { score: 3, maxScore: 4 },
          { score: 2, maxScore: 2 },
        ],
        scoringType: 'rubric_points',
        maxScore: 4,
      })
    ).toEqual({
      overallScore: 9,
      numericPercentage: null,
      letterGrade: null,
      score: '9/10',
    });
  });

  test('reads the ranges off the rubric when grading from a score map', () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        rubricScores: {
          purpose: { score: 4 },
          evidence: { score: 3 },
          conventions: { score: 2 },
        },
        categories: acapCategories,
        minScore: 0,
        maxScore: 4,
        scoringType: 'rubric_points',
      })
    ).toMatchObject({ overallScore: 9, score: '9/10' });
  });

  test('a zero in a category counts as zero points, not as unscored', () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        rubricScores: {
          purpose: { score: 2 },
          evidence: { score: 1 },
          conventions: { score: 0 },
        },
        categories: acapCategories,
        minScore: 0,
        maxScore: 4,
        scoringType: 'rubric_points',
      })
    ).toMatchObject({ overallScore: 3, score: '3/10' });
  });

  test('categories that share one range keep the rounded average', () => {
    expect(
      rubricScaleGradeFieldsFromScores({
        rubricScores: { a: { score: 3 }, b: { score: 2 }, c: { score: 2 } },
        categories: ['a', 'b', 'c'].map((key) => ({
          key,
          label: key,
          description: '',
          weight: 1,
          bands: pointBands(3),
        })),
        minScore: 0,
        maxScore: 3,
        scoringType: 'rubric_points',
      })
    ).toMatchObject({ overallScore: 2, score: '2/3' });
  });
});
