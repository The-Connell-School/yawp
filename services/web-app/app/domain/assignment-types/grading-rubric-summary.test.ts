import { describe, expect, test } from 'bun:test';
import {
  rubricCategoryWeightPercent,
  summarizeGradingRubric,
} from './grading-rubric-summary';

describe('summarizeGradingRubric', () => {
  test('describes a library rubric with band labels', () => {
    const summary = summarizeGradingRubric(
      {
        source: 'daily-pages-engagement-default',
        label: 'Daily Pages',
        scoringType: 'rubric_points',
        minScore: 0,
        maxScore: 30,
        rubricCategories: [
          {
            key: 'engagement_with_prompt',
            label: 'Engagement',
            weight: 1,
            bands: [
              { min: 0, max: 10, label: 'HARDLY THERE', description: 'Low' },
              { min: 11, max: 20, label: 'SHOWED UP', description: 'Mid' },
              { min: 21, max: 30, label: 'ALL IN', description: 'High' },
            ],
          },
        ],
      },
      { libraryRubricTitle: 'Daily Pages engagement' }
    );

    expect(summary.sourceText).toBe('Library rubric: Daily Pages engagement');
    expect(summary.scaleText).toBe('Rubric points, 0–30');
    expect(summary.categories[0]?.levels).toEqual([
      '0–10 · HARDLY THERE',
      '11–20 · SHOWED UP',
      '21–30 · ALL IN',
    ]);
    expect(summary.categories[0]?.weightPercent).toBe(100);
  });

  test('a weight already stored as a percent is not multiplied by 100 again', () => {
    expect(rubricCategoryWeightPercent(1)).toBe(100);
    expect(rubricCategoryWeightPercent(0.25)).toBe(25);
    expect(rubricCategoryWeightPercent(100)).toBe(100);
    expect(rubricCategoryWeightPercent(10000)).toBe(100);

    const summary = summarizeGradingRubric(
      {
        source: 'class-starter-default',
        label: 'Class Starter',
        scoringType: 'points_scale',
        minScore: 0,
        maxScore: 3,
        rubricCategories: [
          {
            key: 'engagement',
            label: 'Engagement',
            weight: 100,
          },
        ],
      },
      { libraryRubricTitle: null }
    );

    expect(summary.categories[0]?.weightPercent).toBe(100);
  });

  test('never shows an internal rubric key as the source', () => {
    const summary = summarizeGradingRubric(
      {
        source: 'assignment-type',
        label: 'Exit Ticket',
        scoringType: 'rubric_points',
        minScore: 0,
        maxScore: 100,
        rubricCategories: [],
      },
      { libraryRubricTitle: 'assignment-type:cexitticket000000000000000' }
    );
    expect(summary.sourceText).not.toContain('assignment-type:');
  });
});
