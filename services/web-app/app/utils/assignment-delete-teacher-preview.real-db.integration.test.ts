import { afterAll, describe, expect, test } from 'bun:test';
import { isLocalDatabaseUrl } from '../../../../packages/prisma/scripts/local-dev/database-url';
import { prisma } from '~/utils/db.server';
import {
  changeAssignmentClasses,
  deleteClassAssignmentDeployment,
} from './assignment-deployment.server';

// Brian, Dec 14: deleting a test 5-Paragraph Essay he had tried and submitted
// himself ("Try it") crashed with the Oops page and left the assignment in
// place. The try-it document's links are ON DELETE SET NULL, which
// Document_artifact_ownership_check refused for a live try-it document.
const run = Boolean(
  process.env.DATABASE_URL && isLocalDatabaseUrl(String(process.env.DATABASE_URL))
);

describe.skipIf(!run)('deleting an assignment the teacher tried (db)', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function scaffold(options: { classes: number; submitted: boolean }) {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const org = await prisma.organization.create({
      data: { name: `Delete try-it ${tag}` },
    });
    const school = await prisma.school.create({
      data: { name: 'Try-it School', code: `TRYIT-${tag}`, organizationId: org.id },
    });
    const teacherUser = await prisma.user.create({
      data: { email: `tryit-teacher-${tag}@example.test` },
    });
    const teacher = await prisma.orgMembership.create({
      data: { userId: teacherUser.id, organizationId: org.id, role: 'TEACHER' },
    });
    const classes: { id: string }[] = [];
    for (let index = 0; index < options.classes; index += 1) {
      classes.push(
        await prisma.class.create({
          data: {
            code: `TRY${index}${tag}`,
            schoolId: school.id,
            teachers: { connect: { id: teacher.id } },
          },
        })
      );
    }
    const type = await prisma.assignmentType.create({
      data: { title: `5-Paragraph Essay ${tag}`, position: 1 },
    });
    const assignment = await prisma.assignment.create({
      data: {
        assignmentTypeId: type.id,
        title: 'Test 5PE',
        prompt: 'Write five paragraphs.',
        classAssignments: {
          create: classes.map((klass) => ({ classId: klass.id })),
        },
      },
      include: { classAssignments: { orderBy: { createdAt: 'asc' } } },
    });
    const deployment = assignment.classAssignments.find(
      (row) => row.classId === classes[0]!.id
    )!;
    const tryIt = await prisma.document.create({
      data: {
        membershipId: teacher.id,
        artifactKind: 'TEACHER_ASSIGNMENT_PREVIEW',
        assignmentTypeId: type.id,
        assignmentId: assignment.id,
        teacherPreviewClassAssignmentId: deployment.id,
        title: 'Test 5PE',
        text: 'this is just a test',
      },
    });
    let submissionId: string | null = null;
    if (options.submitted) {
      const submission = await prisma.submission.create({
        data: {
          documentId: tryIt.id,
          title: 'Test 5PE',
          text: 'this is just a test',
          html: '<p>this is just a test</p>',
          submittedAt: new Date(),
        },
      });
      await prisma.submissionActivity.create({
        data: {
          submissionId: submission.id,
          organizationId: org.id,
          actorType: 'teacher',
          eventType: 'submission.created',
          source: 'submit-document',
          changes: {},
        },
      });
      submissionId = submission.id;
    }
    return { teacher, classes, assignment, tryIt, submissionId };
  }

  test('deletes the assignment and keeps the submitted try-it as a deleted document', async () => {
    const { classes, assignment, tryIt, submissionId } = await scaffold({
      classes: 1,
      submitted: true,
    });

    const deleted = await deleteClassAssignmentDeployment({
      assignmentId: assignment.id,
      classId: classes[0]!.id,
    });

    expect(deleted).toBeTruthy();
    expect(
      await prisma.assignment.findUnique({ where: { id: assignment.id } })
    ).toBeNull();
    const document = await prisma.document.findUniqueOrThrow({
      where: { id: tryIt.id },
    });
    expect(document.deletedAt).not.toBeNull();
    expect(document.artifactKind).toBe('TEACHER_ASSIGNMENT_PREVIEW');
    expect(document.assignmentId).toBeNull();
    expect(document.teacherPreviewClassAssignmentId).toBeNull();
    // The submission and its audit trail stay as they were.
    expect(
      await prisma.submissionActivity.count({ where: { submissionId: submissionId! } })
    ).toBe(1);
  });

  test('deletes an assignment the teacher tried but never submitted', async () => {
    const { classes, assignment, tryIt } = await scaffold({
      classes: 1,
      submitted: false,
    });

    await deleteClassAssignmentDeployment({
      assignmentId: assignment.id,
      classId: classes[0]!.id,
    });

    expect(
      await prisma.assignment.findUnique({ where: { id: assignment.id } })
    ).toBeNull();
    const document = await prisma.document.findUniqueOrThrow({
      where: { id: tryIt.id },
    });
    expect(document.deletedAt).not.toBeNull();
  });

  test('taking the tried class off an assignment keeps the other class', async () => {
    const { teacher, classes, assignment, tryIt } = await scaffold({
      classes: 2,
      submitted: true,
    });

    const plan = await changeAssignmentClasses({
      assignmentId: assignment.id,
      teacherMembershipId: teacher.id,
      requestedClassIds: [classes[1]!.id],
      deployment: {},
    });

    expect(plan.removed).toEqual([classes[0]!.id]);
    expect(
      await prisma.classAssignment.count({ where: { assignmentId: assignment.id } })
    ).toBe(1);
    const document = await prisma.document.findUniqueOrThrow({
      where: { id: tryIt.id },
    });
    expect(document.deletedAt).not.toBeNull();
    expect(document.teacherPreviewClassAssignmentId).toBeNull();
    // The assignment itself is still there, so that link is kept.
    expect(document.assignmentId).toBe(assignment.id);
  });

  test('a live try-it document still needs its links', async () => {
    const { tryIt } = await scaffold({ classes: 1, submitted: false });

    await expect(
      (async () =>
        prisma.document.update({
          where: { id: tryIt.id },
          data: { teacherPreviewClassAssignmentId: null },
        }))()
    ).rejects.toThrow(/Document_artifact_ownership_check/);
  });
});
