import { beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  submission: { findMany: mock() },
};

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/utils/db.server.js', () => ({ prisma }));

const { loadRecentlyGradedForStudent, RECENTLY_GRADED_WINDOW_DAYS } =
  await import('./student-recently-graded.server');

const NOW = new Date('2026-11-30T17:00:00Z');

function row({
  id,
  documentId = `doc-${id}`,
  releasedAt = '2026-11-29T15:00:00Z',
  submittedAt = '2026-11-28T15:00:00Z',
  documentSubmissions,
  title = 'Catcher',
}: {
  id: string;
  documentId?: string;
  releasedAt?: string;
  submittedAt?: string;
  documentSubmissions?: Array<{
    id: string;
    releasedAt: string | null;
    submittedAt: string;
  }>;
  title?: string;
}) {
  return {
    id,
    title,
    releasedAt: new Date(releasedAt),
    submittedAt: new Date(submittedAt),
    document: {
      id: documentId,
      title,
      assignment: { title, assignmentType: { title: 'Exit Ticket' } },
      classAssignment: {
        class: { id: 'class-1', grade: '9', period: '2', title: 'English 9' },
        assignment: { title, assignmentType: { title: 'Exit Ticket' } },
      },
      submissions: (
        documentSubmissions ?? [{ id, releasedAt, submittedAt }]
      ).map((submission) => ({
        ...submission,
        releasedAt: submission.releasedAt
          ? new Date(submission.releasedAt)
          : null,
        submittedAt: new Date(submission.submittedAt),
      })),
    },
  };
}

describe('loadRecentlyGradedForStudent', () => {
  beforeEach(() => {
    prisma.submission.findMany.mockReset();
  });

  test('only asks for released, visible grades on the student’s own work in their current classes', async () => {
    prisma.submission.findMany.mockResolvedValue([]);

    await loadRecentlyGradedForStudent('student-1', { now: NOW });

    const args = prisma.submission.findMany.mock.calls[0][0];
    expect(args.where.releasedAt.not).toBeNull();
    expect(args.where.releasedAt.gte).toEqual(
      new Date(NOW.getTime() - RECENTLY_GRADED_WINDOW_DAYS * 86_400_000)
    );
    expect(args.where.archivedAt).toBeNull();
    expect(args.where.unsubmittedAt).toBeNull();
    expect(args.where.document.membershipId).toBe('student-1');
    expect(args.where.document.artifactKind).toBe('STUDENT');
    expect(args.where.document.deletedAt).toBeNull();
    expect(args.where.document.classAssignment.class).toEqual({
      isArchived: false,
      students: { some: { id: 'student-1' } },
    });
    expect(args.orderBy).toEqual({ releasedAt: 'desc' });
  });

  test('returns a link straight to the graded submission, newest grade first', async () => {
    prisma.submission.findMany.mockResolvedValue([
      row({ id: 'sub-2', releasedAt: '2026-11-30T12:00:00Z', title: 'Catcher 2' }),
      row({ id: 'sub-1', releasedAt: '2026-11-29T12:00:00Z' }),
    ]);

    const items = await loadRecentlyGradedForStudent('student-1', { now: NOW });

    expect(items.map((item) => item.submissionId)).toEqual(['sub-2', 'sub-1']);
    expect(items[0]).toMatchObject({
      title: 'Catcher 2',
      assignmentTypeTitle: 'Exit Ticket',
      classId: 'class-1',
      classLabel: 'English 9',
      href: `/app/submissions/sub-2?exitTo=${encodeURIComponent('/app')}`,
      releasedAt: '2026-11-30T12:00:00.000Z',
    });
  });

  test('skips a graded paper the student has since resubmitted and is waiting on', async () => {
    prisma.submission.findMany.mockResolvedValue([
      row({
        id: 'sub-old',
        documentSubmissions: [
          { id: 'sub-new', releasedAt: null, submittedAt: '2026-11-30T10:00:00Z' },
          { id: 'sub-old', releasedAt: '2026-11-29T15:00:00Z', submittedAt: '2026-11-28T15:00:00Z' },
        ],
      }),
    ]);

    const items = await loadRecentlyGradedForStudent('student-1', { now: NOW });

    expect(items).toEqual([]);
  });

  test('shows one card per document and respects the limit', async () => {
    prisma.submission.findMany.mockResolvedValue([
      row({ id: 'a', documentId: 'doc-1', releasedAt: '2026-11-30T12:00:00Z',
        documentSubmissions: [
          { id: 'a', releasedAt: '2026-11-30T12:00:00Z', submittedAt: '2026-11-29T12:00:00Z' },
          { id: 'b', releasedAt: '2026-11-28T12:00:00Z', submittedAt: '2026-11-27T12:00:00Z' },
        ] }),
      row({ id: 'b', documentId: 'doc-1', releasedAt: '2026-11-28T12:00:00Z',
        documentSubmissions: [
          { id: 'a', releasedAt: '2026-11-30T12:00:00Z', submittedAt: '2026-11-29T12:00:00Z' },
          { id: 'b', releasedAt: '2026-11-28T12:00:00Z', submittedAt: '2026-11-27T12:00:00Z' },
        ] }),
      row({ id: 'c', releasedAt: '2026-11-27T12:00:00Z' }),
      row({ id: 'd', releasedAt: '2026-11-26T12:00:00Z' }),
    ]);

    const items = await loadRecentlyGradedForStudent('student-1', {
      now: NOW,
      limit: 2,
    });

    expect(items.map((item) => item.submissionId)).toEqual(['a', 'c']);
  });

  test('never carries the score or feedback to the dashboard', async () => {
    prisma.submission.findMany.mockResolvedValue([row({ id: 'sub-1' })]);

    await loadRecentlyGradedForStudent('student-1', { now: NOW });

    const select = prisma.submission.findMany.mock.calls[0][0].select;
    for (const field of ['score', 'feedback', 'rubricScores', 'letterGrade', 'numericPercentage', 'overallComment']) {
      expect(select[field]).toBeUndefined();
    }
  });
});
