import { prisma } from '~/utils/db.server.js';
import { HIDE_AP_HISTORY_DOCUMENT_WHERE } from '~/utils/assignment-type-access.server';
import { formatClassCardTitle } from '~/utils/class-display';
import { latestVisibleStudentSubmission } from '~/utils/student-document-status';

/** How far back the student dashboard looks for grades to surface. */
export const RECENTLY_GRADED_WINDOW_DAYS = 21;
export const RECENTLY_GRADED_DEFAULT_LIMIT = 6;

export type RecentlyGradedItem = {
  submissionId: string;
  documentId: string;
  title: string;
  assignmentTypeTitle: string | null;
  classId: string;
  classLabel: string;
  releasedAt: string;
  href: string;
};

/**
 * Grades a student can see right now, newest first, for the "Recently graded"
 * strip on the student dashboard.
 *
 * Only released grades count (`releasedAt`), the same rule the submission page
 * and the class Documents tab use, so a teacher mid-grading never leaks
 * anything. A paper the student has resubmitted since its grade came back is
 * left off: its document is "Submitted" again everywhere else, and the old
 * grade is still in the document's version history.
 *
 * Nothing about the grade itself (score, feedback, rubric) is read here. The
 * card only says the work is graded and links straight to the graded
 * submission, which applies its own release check.
 */
export async function loadRecentlyGradedForStudent(
  membershipId: string,
  {
    now = new Date(),
    limit = RECENTLY_GRADED_DEFAULT_LIMIT,
    exitTo = '/app',
  }: { now?: Date; limit?: number; exitTo?: string } = {}
): Promise<RecentlyGradedItem[]> {
  const since = new Date(
    now.getTime() - RECENTLY_GRADED_WINDOW_DAYS * 24 * 60 * 60 * 1000
  );

  const rows = await prisma.submission.findMany({
    where: {
      releasedAt: { not: null, gte: since },
      archivedAt: null,
      unsubmittedAt: null,
      document: {
        membershipId,
        artifactKind: 'STUDENT',
        deletedAt: null,
        classAssignment: {
          class: {
            isArchived: false,
            students: { some: { id: membershipId } },
          },
        },
        ...HIDE_AP_HISTORY_DOCUMENT_WHERE,
      },
    },
    orderBy: { releasedAt: 'desc' },
    // Enough to fill the strip after dropping resubmitted or duplicate docs.
    take: limit * 4,
    select: {
      id: true,
      title: true,
      releasedAt: true,
      submittedAt: true,
      document: {
        select: {
          id: true,
          title: true,
          assignment: {
            select: {
              title: true,
              assignmentType: { select: { title: true } },
            },
          },
          classAssignment: {
            select: {
              class: {
                select: { id: true, grade: true, period: true, title: true },
              },
              assignment: {
                select: {
                  title: true,
                  assignmentType: { select: { title: true } },
                },
              },
            },
          },
          submissions: {
            where: { archivedAt: null, unsubmittedAt: null },
            orderBy: { submittedAt: 'desc' },
            select: { id: true, releasedAt: true, submittedAt: true },
          },
        },
      },
    },
  });

  const seenDocuments = new Set<string>();
  const items: RecentlyGradedItem[] = [];

  for (const row of rows) {
    if (items.length >= limit) break;
    const { document } = row;
    if (!row.releasedAt || !document.classAssignment) continue;
    if (seenDocuments.has(document.id)) continue;

    const latest = latestVisibleStudentSubmission(document.submissions);
    if (!latest || latest.id !== row.id) continue;
    seenDocuments.add(document.id);

    const assignment = document.classAssignment.assignment ?? document.assignment;
    const title =
      assignment?.title?.trim() ||
      document.title?.trim() ||
      row.title?.trim() ||
      'Untitled assignment';

    items.push({
      submissionId: row.id,
      documentId: document.id,
      title,
      assignmentTypeTitle: assignment?.assignmentType.title ?? null,
      classId: document.classAssignment.class.id,
      classLabel: formatClassCardTitle(document.classAssignment.class),
      releasedAt: row.releasedAt.toISOString(),
      href: `/app/submissions/${row.id}?exitTo=${encodeURIComponent(exitTo)}`,
    });
  }

  return items;
}
