import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import assignmentModuleInstructions from '../../fixtures/prod-fidelity/assignment-module-instructions.json';
import assignmentTypes from '../../fixtures/prod-fidelity/assignment-types.json';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const rollbackSql = readFileSync(join(import.meta.dir, 'rollback.sql'), 'utf8');

const ACT_TYPE_ID = 'cmpphw7w303lh01l15z0pr6nd';
const GRADE_STEP_ID = 'cmpq453dw001e01l6iyz58orb';
const WELCOME_STEP_ID = 'cmpq4s0dy001h01l6ry8o5sgo';

/** One statement: from its `-- name` header to the next one. */
function statementFor(source: string, name: string): string {
  const start = source.indexOf(`\n-- ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const next = source.indexOf('\n\n-- ', start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

const gradeStep = assignmentModuleInstructions.find(
  (row) => row.id === GRADE_STEP_ID
)!;
const welcomeStep = assignmentModuleInstructions.find(
  (row) => row.id === WELCOME_STEP_ID
)!;

describe('ACT Writing rubric migration', () => {
  test('gives the production ACT type its kind, only when it has none', () => {
    const kind = statementFor(sql, 'kind');
    expect(kind).toContain(`at."id" = '${ACT_TYPE_ID}'`);
    expect(kind).toContain(`at."kind" IS NULL`);
    expect(kind).toContain(`"kind" = 'act_writing'`);
    const set = kind.slice(kind.indexOf('SET'), kind.indexOf('WHERE'));
    expect(set).not.toMatch(/title|rubric|grading|description|position|image/i);
  });

  test('never writes rows, deletes rows, or touches student work', () => {
    expect(sql).not.toMatch(/INSERT INTO|DELETE FROM/);
    expect(sql).not.toMatch(/UPDATE "(Assignment|Submission|Document|Rubric|ClassAssignment)"/);
  });

  test('edits the two ACT steps by id with replace(), so admin edits survive', () => {
    expect(statementFor(sql, 'grade-tutor')).toContain(`"id" = '${GRADE_STEP_ID}'`);
    expect(statementFor(sql, 'welcome-typo')).toContain(`"id" = '${WELCOME_STEP_ID}'`);
    expect(sql.match(/UPDATE "AssignmentModuleInstruction"/g)).toHaveLength(2);
    expect(sql).not.toMatch(/"tutorInstructions" = \$act\$/);
  });

  test('the fixture agrees: kind, 2-12 overall, and the typo fix', () => {
    const act = assignmentTypes.find((type) => type.id === ACT_TYPE_ID)!;
    expect(act.kind).toBe('act_writing');
    expect(act.rubricJson).toEqual({ categories: [] });

    expect(gradeStep.tutorInstructions).toContain('OVERALL WRITING SCORE: 2-12');
    expect(gradeStep.tutorInstructions).toContain('Overall Writing score: [score]/12');
    expect(gradeStep.tutorInstructions).not.toContain('Overall: [score]/6');
    expect(gradeStep.prompt).toContain('Overall Writing score (2-12');
    expect(welcomeStep.prompt).toContain('thoughtful, organized essay instead');
  });

  test('the rollback takes the kind back off and restores the old text', () => {
    expect(rollbackSql).toContain(`"kind" = NULL`);
    expect(rollbackSql).toContain(`AND "kind" = 'act_writing'`);
    expect(rollbackSql).toContain('Overall: [score]/6');
    expect(rollbackSql).toContain('thoughful, organized essay  instead');
  });
});
