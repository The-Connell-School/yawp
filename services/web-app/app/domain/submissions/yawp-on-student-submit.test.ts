import { describe, expect, test } from 'bun:test';
import { yawpOnStudentSubmit } from './yawp-on-student-submit';

describe('yawpOnStudentSubmit', () => {
  const base = {
    role: 'STUDENT',
    plan: 'SCHOOL',
    isTeacherPreview: false,
    schoolFlagOn: true,
    celebrationSoundEnabled: true,
  };

  test('a student at a school with the flag on gets the celebration with sound', () => {
    expect(yawpOnStudentSubmit(base)).toEqual({ sound: true });
  });

  test("the teacher's Celebration sound switch only turns the sound off", () => {
    expect(
      yawpOnStudentSubmit({ ...base, celebrationSoundEnabled: false })
    ).toEqual({ sound: false });
  });

  test('a document with no assignment plays the sound', () => {
    expect(
      yawpOnStudentSubmit({ ...base, celebrationSoundEnabled: null })
    ).toEqual({ sound: true });
  });

  test('no celebration at a school with the flag off', () => {
    expect(yawpOnStudentSubmit({ ...base, schoolFlagOn: false })).toBeNull();
  });

  test('free-tier classes always get it', () => {
    expect(
      yawpOnStudentSubmit({ ...base, plan: 'FREE_CLASSROOM', schoolFlagOn: false })
    ).toEqual({ sound: true });
  });

  test("a teacher's Try it preview celebrates like a student would", () => {
    expect(
      yawpOnStudentSubmit({ ...base, role: 'TEACHER', isTeacherPreview: true })
    ).toEqual({ sound: true });
  });

  test('a teacher or admin submitting for a student sees nothing', () => {
    expect(yawpOnStudentSubmit({ ...base, role: 'TEACHER' })).toBeNull();
    expect(yawpOnStudentSubmit({ ...base, role: 'ADMIN' })).toBeNull();
  });
});
