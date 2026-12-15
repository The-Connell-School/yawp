import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import assignmentModuleInstructions from '../../fixtures/prod-fidelity/assignment-module-instructions.json';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const rollbackSql = readFileSync(join(import.meta.dir, 'rollback.sql'), 'utf8');
const gaSource = readFileSync(
  join(
    import.meta.dir,
    '../../../../services/web-app/app/domain/assignment-types/act-writing-assignment-type.ts'
  ),
  'utf8'
);

const GRADE_STEP_ID = 'cmpq453dw001e01l6iyz58orb';
const readerLines = /export const ACT_READER_LINES = `([\s\S]*?)`;/.exec(gaSource)![1]!;
const gradeStep = assignmentModuleInstructions.find((row) => row.id === GRADE_STEP_ID)!;

describe('ACT reader calibration migration', () => {
  test('gives the Tutor the same reader lines as the Grading Assistant', () => {
    expect(readerLines).toContain('HOW ACT READERS DRAW THE LINES');
    expect(sql).toContain(readerLines);
  });

  test('edits only the live Grade my Essay! step, by id, with replace()', () => {
    expect(sql.match(/UPDATE "AssignmentModuleInstruction"/g)).toHaveLength(2);
    expect(sql.match(/WHERE "id" = '([^']+)'/g)).toEqual([
      `WHERE "id" = '${GRADE_STEP_ID}'`,
      `WHERE "id" = '${GRADE_STEP_ID}'`,
    ]);
    expect(sql).not.toMatch(/"tutorInstructions" = \$act\$/);
    expect(sql).not.toMatch(/INSERT INTO|DELETE FROM|UPDATE "(Assignment|Submission|Document|AssignmentType)"/);
  });

  test('adds the section only once', () => {
    expect(sql).toContain(`NOT LIKE '%HOW ACT READERS DRAW THE LINES%'`);
  });

  test('the fixture agrees', () => {
    const text = gradeStep.tutorInstructions!;
    expect(text).toContain(readerLines);
    expect(text).toContain('2. SCORE TO THE CRITERIA.');
    expect(text).not.toContain('A 6 IS POSSIBLE');
    expect(text).not.toContain('A 6 IS RARE');
    expect(text).not.toContain('our anchor set');
    expect(text).not.toContain('GO WITH THE LOWER ONE');
  });

  test('the rollback takes the section out and restores the old rule', () => {
    expect(rollbackSql).toContain(readerLines);
    expect(rollbackSql).toContain('2. A 6 IS RARE.');
    expect(rollbackSql).toContain('GO WITH THE LOWER ONE');
    expect(rollbackSql).toContain(`WHERE "id" = '${GRADE_STEP_ID}'`);
  });
});
