import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import shortResponseSource from './library/short-response.json';
import { parseRubricSchema } from './rubric-schema';
import { validateRubricPromotion } from './rubric-promotion';
import { STARTER_RUBRICS } from './starter-rubrics';
import { buildGradingPromptShape } from '~/domain/grading/grading-prompt-shape';

const migrationSql = readFileSync(
  join(
    import.meta.dir,
    '../../../../../packages/prisma/migrations/20261128233000_short_response_library_rubric/migration.sql'
  ),
  'utf8'
);

describe('Short Response library rubric', () => {
  test('parses and passes the same promotion checks as the rubric catalog', () => {
    const parsed = parseRubricSchema(shortResponseSource);
    expect(parsed.ok).toBe(true);
    expect(validateRubricPromotion(shortResponseSource)).toMatchObject({ ok: true });
  });

  test('names the four criteria from the paste pack, in order of importance', () => {
    const categories = shortResponseSource.rubric.categories;
    expect(categories.map((c) => c.label)).toEqual([
      'Answers the prompt',
      'Specific support',
      'Explanation',
      'Readability',
    ]);
    const weights = categories.map((c) => c.weight);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 5);
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
  });

  test('grades holistically on the four Five-Paragraph Essay tiers with no per-category feedback', () => {
    expect(shortResponseSource.scoringMode).toBe('holistic_tier');
    expect(shortResponseSource.outputSchema.scoringMode).toBe('holistic_tier');
    for (const category of shortResponseSource.rubric.categories) {
      expect(category.feedbackEnabled).toBe(false);
      expect(category.scoreLabels.map((l) => l.label)).toEqual([
        'Not Present',
        'Needs More',
        'Good',
        'Excellent',
      ]);
    }
    const instructions = shortResponseSource.promptConfig.gradingInstructions;
    expect(instructions).toContain('Excellent (90–100%)');
    expect(instructions).toContain('Good (80–89%)');
    expect(instructions).toContain('Needs More (70–79%)');
    expect(instructions).toContain('Not Present (0–69%)');
    expect(instructions).toContain('UNIVERSAL GRADING ASSISTANT INSTRUCTIONS');
    expect(instructions).toContain('SHORT RESPONSE: ASSIGNMENT INSTRUCTIONS');
  });

  test('the grading prompt asks for one holistic tier and points, not category feedback', () => {
    const parsed = parseRubricSchema(shortResponseSource);
    if (!parsed.ok) throw new Error(parsed.error);
    const shape = buildGradingPromptShape({
      categories: parsed.schema.rubric.categories,
      minScore: parsed.schema.scoringScale.minScore,
      maxScore: parsed.schema.scoringScale.maxScore,
      studentFirstName: 'Sam',
      scoringMode: 'holistic_tier',
      assignmentPointTotal: 20,
      outputSchema: parsed.schema.outputSchema,
    });
    expect(shape.holisticScoring).toBe(true);
    expect(shape.bandScored).toBe(false);
    expect(shape.categoryFeedbackEnabled).toBe(false);
    expect(JSON.stringify(shape)).toContain('Categories explain the decision');
  });

  test('is a starter rubric, appended after C-E-R', () => {
    const names = STARTER_RUBRICS.map((rubric) => rubric.name);
    expect(names.at(-1)).toBe('short-response');
    expect(names.at(-2)).toBe('c-e-r');
  });

  test('the migration inserts the same document only when the row is missing', () => {
    expect(migrationSql).toContain('INSERT INTO "Rubric"');
    expect(migrationSql).toContain(
      `WHERE NOT EXISTS (SELECT 1 FROM "Rubric" WHERE "name" = 'short-response')`
    );
    expect(migrationSql).not.toMatch(/UPDATE\s+"Rubric"/i);
    expect(migrationSql).not.toMatch(/UPDATE\s+"AssignmentType"/i);
    const literal = migrationSql.match(/'(\{[\s\S]*\})'::jsonb/);
    expect(literal).not.toBeNull();
    const stored = JSON.parse(literal![1].replace(/''/g, "'"));
    expect(stored).toEqual(shortResponseSource);
  });
});
