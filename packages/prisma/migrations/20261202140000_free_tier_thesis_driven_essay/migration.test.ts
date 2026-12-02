import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8');
const PROD_ASSIGNMENT_TYPE_ID = 'clxiepcvs0004h87lutw2n5lt';

describe('free classroom Thesis-Driven Essay migration', () => {
  test('sets the kind on the production type id only, and only when it has none', () => {
    expect(sql).toContain(`at."id" = '${PROD_ASSIGNMENT_TYPE_ID}'`);
    expect(sql).toContain(`at."kind" IS NULL`);
    expect(sql).toContain(`"kind" = 'thesis_driven_essay'`);
    expect(sql).not.toMatch(/"title"/i);
  });

  test('changes nothing else on the type', () => {
    const update = sql.slice(
      sql.indexOf('UPDATE "AssignmentType"'),
      sql.indexOf('WHERE at."id"')
    );
    expect(update).not.toMatch(/rubric|grading|description|position|image/i);
  });

  test('grants free orgs like the other bundle types (insert-only, on conflict do nothing)', () => {
    expect(sql).toContain('INSERT INTO "OrganizationAssignmentType"');
    expect(sql).toContain(`o."plan" = 'FREE_CLASSROOM'`);
    expect(sql).toContain(`t."kind" = 'thesis_driven_essay'`);
    expect(sql).toContain(
      'ON CONFLICT ("organizationId", "assignmentTypeId") DO NOTHING'
    );
  });
});
