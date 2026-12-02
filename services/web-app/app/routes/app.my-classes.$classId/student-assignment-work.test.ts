import { describe, expect, test } from 'bun:test';
import { buildStudentAssignmentWork } from './student-class-detail-view';

type Docs = Parameters<typeof buildStudentAssignmentWork>[0];

const exitTo = '/app/my-classes/class-1';

function doc(overrides: Record<string, unknown>) {
  return {
    id: 'doc-1',
    classAssignmentId: 'ca-1',
    group: null,
    submissions: [],
    ...overrides,
  };
}

describe('buildStudentAssignmentWork', () => {
  test('a released grade links straight to the graded submission', () => {
    const work = buildStudentAssignmentWork(
      [
        doc({
          submissions: [
            { id: 'sub-1', releasedAt: new Date('2026-11-30'), submittedAt: new Date('2026-11-29') },
          ],
        }),
      ] as unknown as Docs,
      exitTo
    );

    expect(work.get('ca-1')).toEqual({
      status: 'graded',
      targetPath: `/app/submissions/sub-1?exitTo=${encodeURIComponent(exitTo)}`,
    });
  });

  test('an unreleased grade still reads as submitted', () => {
    const work = buildStudentAssignmentWork(
      [
        doc({
          submissions: [
            { id: 'sub-1', releasedAt: null, submittedAt: new Date('2026-11-29') },
          ],
        }),
      ] as unknown as Docs,
      exitTo
    );

    expect(work.get('ca-1')?.status).toBe('submitted');
  });

  test('a released grade is not hidden behind a newer draft of the same assignment', () => {
    const work = buildStudentAssignmentWork(
      [
        doc({ id: 'doc-new', submissions: [] }),
        doc({
          id: 'doc-old',
          submissions: [
            { id: 'sub-old', releasedAt: new Date('2026-11-20'), submittedAt: new Date('2026-11-19') },
          ],
        }),
        doc({ id: 'practice', classAssignmentId: null }),
      ] as unknown as Docs,
      exitTo
    );

    expect(work.size).toBe(1);
    expect(work.get('ca-1')).toEqual({
      status: 'graded',
      targetPath: `/app/submissions/sub-old?exitTo=${encodeURIComponent(exitTo)}`,
    });
  });

  test('ties go to the newest document', () => {
    const work = buildStudentAssignmentWork(
      [
        doc({ id: 'doc-new', submissions: [] }),
        doc({ id: 'doc-old', submissions: [] }),
      ] as unknown as Docs,
      exitTo
    );

    expect(work.get('ca-1')?.targetPath).toContain('/app/documents/doc-new');
  });
});
