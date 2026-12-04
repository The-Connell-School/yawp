import { prisma } from '~/utils/db.server';

/**
 * True once the teacher has at least one released, graded student submission
 * in their classes. It mirrors the filter Reporter's tools read from
 * (reporter-tools.server.ts), so "nothing graded yet" on Reporter's start
 * screen means Reporter really has nothing to report on.
 */
export async function teacherHasReleasedGrades({
  organizationId,
  teacherMembershipId,
}: {
  organizationId: string;
  teacherMembershipId: string;
}): Promise<boolean> {
  const submission = await prisma.submission.findFirst({
    where: {
      releasedAt: { not: null },
      gradedAt: { not: null },
      archivedAt: null,
      document: {
        artifactKind: 'STUDENT',
        classAssignment: {
          class: {
            teachers: { some: { id: teacherMembershipId } },
            school: { organizationId },
          },
        },
      },
    },
    select: { id: true },
  });
  return submission !== null;
}
