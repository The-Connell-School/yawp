import { describe, expect, test } from 'bun:test';
import { yawpOnAssignmentCreate } from './yawp-on-assignment-create';

describe('who gets the Yawp! celebration when they create an assignment', () => {
  test('a free-tier teacher always does', () => {
    expect(
      yawpOnAssignmentCreate({ role: 'TEACHER', plan: 'FREE_CLASSROOM', schoolFlagOn: false })
    ).toBe(true);
  });

  test('a school (paid) teacher does when the flag is on for their school', () => {
    expect(
      yawpOnAssignmentCreate({ role: 'TEACHER', plan: 'SCHOOL', schoolFlagOn: true })
    ).toBe(true);
  });

  test('a school (paid) teacher does not while the flag is off', () => {
    expect(
      yawpOnAssignmentCreate({ role: 'TEACHER', plan: 'SCHOOL', schoolFlagOn: false })
    ).toBe(false);
  });

  test('students and admins never do', () => {
    for (const role of ['STUDENT', 'ADMIN']) {
      expect(
        yawpOnAssignmentCreate({ role, plan: 'FREE_CLASSROOM', schoolFlagOn: true })
      ).toBe(false);
    }
  });
});
