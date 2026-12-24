import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { prisma } from '~/utils/db.server';
import {
  cancelOrganizationDeletion,
  deleteOrganizationData,
  executeDueOrganizationDeletions,
  exportOrganizationData,
  scheduleOrganizationDeletion,
} from './data-lifecycle.server';

const databaseUrl = process.env.DATABASE_URL ?? '';
const enabled = /localhost|127\.0\.0\.1/.test(databaseUrl);
const suite = enabled ? describe : describe.skip;

const prefix = `org-privacy-${Date.now()}`;
const createdOrgIds: string[] = [];
const createdUserIds: string[] = [];
const createdAssignmentTypeIds: string[] = [];

async function createOrgFixture(label: string) {
  const org = await prisma.organization.create({
    data: { name: `${prefix} ${label}` },
  });
  createdOrgIds.push(org.id);

  const school = await prisma.school.create({
    data: {
      name: `${label} School`,
      code: `${prefix}-${label}`.slice(0, 40),
      organizationId: org.id,
    },
  });
  const klass = await prisma.class.create({
    data: {
      title: `${label} Period 1`,
      code: `${label.slice(0, 3).toUpperCase()}001`,
      schoolId: school.id,
      studentJoinToken: `${prefix}-${label}-join`,
    },
  });

  const teacherUser = await prisma.user.create({
    data: {
      name: `${label} Teacher`,
      email: `${prefix}-${label}-teacher@example.test`,
      password: { create: { hash: 'not-a-real-hash' } },
    },
  });
  const studentUser = await prisma.user.create({
    data: {
      name: `${label} Student`,
      email: `${prefix}-${label}-student@example.test`,
      password: { create: { hash: 'not-a-real-hash' } },
    },
  });
  createdUserIds.push(teacherUser.id, studentUser.id);

  const teacher = await prisma.orgMembership.create({
    data: {
      userId: teacherUser.id,
      organizationId: org.id,
      role: 'TEACHER',
      isOrgOwner: true,
    },
  });
  const student = await prisma.orgMembership.create({
    data: {
      userId: studentUser.id,
      organizationId: org.id,
      role: 'STUDENT',
    },
  });

  const assignmentType = await prisma.assignmentType.create({
    data: {
      title: `${prefix} ${label} type`,
      position: 9000,
      ownerOrgId: org.id,
    },
  });
  createdAssignmentTypeIds.push(assignmentType.id);

  const assignment = await prisma.assignment.create({
    data: {
      assignmentTypeId: assignmentType.id,
      title: `${label} Essay`,
      prompt: `Write about ${label}.`,
    },
  });
  const classAssignment = await prisma.classAssignment.create({
    data: {
      assignmentId: assignment.id,
      classId: klass.id,
    },
  });
  const document = await prisma.document.create({
    data: {
      title: `${label} Draft`,
      text: `${label} student writing`,
      html: `<p>${label} student writing</p>`,
      membershipId: student.id,
      assignmentTypeId: assignmentType.id,
      assignmentId: assignment.id,
      classAssignmentId: classAssignment.id,
    },
  });
  const submission = await prisma.submission.create({
    data: {
      title: `${label} Draft`,
      text: `${label} submitted writing`,
      html: `<p>${label} submitted writing</p>`,
      submittedAt: new Date('2026-11-01T00:00:00.000Z'),
      score: '18/20',
      feedback: `${label} teacher feedback`,
      documentId: document.id,
    },
  });
  await prisma.invitation.create({
    data: {
      type: 'onboard-owner',
      target: `${prefix}-${label}-invite@example.test`,
      secret: 'invitation-secret-must-not-export',
      algorithm: 'SHA-256',
      digits: 6,
      period: 30,
      charSet: 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789',
      organizationId: org.id,
      metadata: JSON.stringify({ organizationId: org.id }),
    },
  });

  return {
    org,
    school,
    klass,
    teacherUser,
    studentUser,
    teacher,
    student,
    assignment,
    document,
    submission,
  };
}

suite('organization data export and deletion', () => {
  let orgA: Awaited<ReturnType<typeof createOrgFixture>>;
  let orgB: Awaited<ReturnType<typeof createOrgFixture>>;
  const actor = {
    id: 'super-admin-test',
    email: 'super-admin-privacy@example.test',
  };

  beforeAll(async () => {
    if (!enabled) return;
    orgA = await createOrgFixture('alpha');
    orgB = await createOrgFixture('bravo');
  });

  afterAll(async () => {
    if (!enabled) return;
    await prisma.organizationDataAudit.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.organizationDeletionSchedule.deleteMany({
      where: { organizationId: { in: createdOrgIds } },
    });
    await prisma.googleDriveGrant.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    for (const orgId of createdOrgIds) {
      const remaining = await prisma.organization.findUnique({
        where: { id: orgId },
      });
      if (!remaining) continue;
      const memberships = await prisma.orgMembership.findMany({
        where: { organizationId: orgId },
        select: { id: true },
      });
      await prisma.lessonPlanCourse.deleteMany({
        where: { membershipId: { in: memberships.map((row) => row.id) } },
      });
      await prisma.submission.deleteMany({
        where: { document: { membership: { organizationId: orgId } } },
      });
      await prisma.document.deleteMany({
        where: { membership: { organizationId: orgId } },
      });
      await prisma.classAssignment.deleteMany({
        where: { class: { school: { organizationId: orgId } } },
      });
      await prisma.assignment.deleteMany({
        where: { assignmentType: { ownerOrgId: orgId } },
      });
      await prisma.assignmentType.deleteMany({
        where: { ownerOrgId: orgId },
      });
      await prisma.invitation.deleteMany({ where: { organizationId: orgId } });
      await prisma.class.deleteMany({
        where: { school: { organizationId: orgId } },
      });
      await prisma.school.deleteMany({ where: { organizationId: orgId } });
      await prisma.orgMembership.deleteMany({ where: { organizationId: orgId } });
      await prisma.organization.delete({ where: { id: orgId } });
    }
    await prisma.assignment.deleteMany({
      where: { assignmentTypeId: { in: createdAssignmentTypeIds } },
    });
    await prisma.assignmentType.deleteMany({
      where: { id: { in: createdAssignmentTypeIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  test('export includes classroom records for the requested organization only', async () => {
    const exported = await exportOrganizationData({
      organizationId: orgA.org.id,
      actor,
    });

    expect(exported.organization.id).toBe(orgA.org.id);
    expect(exported.organization.name).toBe(orgA.org.name);
    expect(exported.memberships.map((row) => row.user.email).sort()).toEqual(
      [orgA.studentUser.email, orgA.teacherUser.email].sort()
    );
    expect(exported.documents.some((row) => row.text === 'alpha student writing')).toBe(
      true
    );
    expect(
      exported.submissions.some((row) => row.text === 'alpha submitted writing')
    ).toBe(true);
    expect(exported.schools.some((row) => row.id === orgA.school.id)).toBe(true);
    expect(exported.classes.some((row) => row.id === orgA.klass.id)).toBe(true);

    const serialized = JSON.stringify(exported);
    expect(serialized).not.toContain('not-a-real-hash');
    expect(serialized).not.toContain('invitation-secret-must-not-export');
    expect(serialized).not.toContain(orgB.org.id);
    expect(serialized).not.toContain('bravo student writing');
    expect(serialized).not.toContain(orgB.studentUser.email);
  });

  test('export writes an audit record for the requested organization', async () => {
    await exportOrganizationData({
      organizationId: orgA.org.id,
      actor,
    });
    const audit = await prisma.organizationDataAudit.findFirst({
      where: {
        organizationId: orgA.org.id,
        action: 'EXPORT',
        actorEmail: actor.email,
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.organizationName).toBe(orgA.org.name);
  });

  test('deletion refuses a confirmation that does not match the target organization', async () => {
    await expect(
      deleteOrganizationData({
        organizationId: orgA.org.id,
        actor,
        confirmation: orgB.org.name,
        actorMembershipOrganizationId: null,
      })
    ).rejects.toThrow(/organization name/i);

    expect(
      await prisma.organization.findUnique({ where: { id: orgA.org.id } })
    ).not.toBeNull();
    expect(
      await prisma.organization.findUnique({ where: { id: orgB.org.id } })
    ).not.toBeNull();
  });

  test('scheduled deletion can be cancelled and does not delete data', async () => {
    const scheduledFor = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await scheduleOrganizationDeletion({
      organizationId: orgA.org.id,
      actor,
      confirmation: orgA.org.name,
      scheduledFor,
      actorMembershipOrganizationId: null,
    });
    const pending = await prisma.organizationDeletionSchedule.findUnique({
      where: { organizationId: orgA.org.id },
    });
    expect(pending?.status).toBe('PENDING');

    await cancelOrganizationDeletion({
      organizationId: orgA.org.id,
      actor,
    });
    const cancelled = await prisma.organizationDeletionSchedule.findUnique({
      where: { organizationId: orgA.org.id },
    });
    expect(cancelled?.status).toBe('CANCELLED');
    expect(
      await prisma.document.findUnique({ where: { id: orgA.document.id } })
    ).not.toBeNull();
  });

  test('confirmed deletion removes the target organization and leaves the other organization intact', async () => {
    await deleteOrganizationData({
      organizationId: orgA.org.id,
      actor,
      confirmation: orgA.org.name,
      actorMembershipOrganizationId: null,
    });

    expect(
      await prisma.organization.findUnique({ where: { id: orgA.org.id } })
    ).toBeNull();
    expect(
      await prisma.document.findUnique({ where: { id: orgA.document.id } })
    ).toBeNull();
    expect(
      await prisma.submission.findUnique({ where: { id: orgA.submission.id } })
    ).toBeNull();
    expect(
      await prisma.user.findUnique({ where: { id: orgA.studentUser.id } })
    ).toBeNull();

    expect(
      await prisma.organization.findUnique({ where: { id: orgB.org.id } })
    ).not.toBeNull();
    expect(
      await prisma.document.findUnique({ where: { id: orgB.document.id } })
    ).not.toBeNull();
    expect(
      await prisma.user.findUnique({ where: { id: orgB.studentUser.id } })
    ).not.toBeNull();

    const audit = await prisma.organizationDataAudit.findFirst({
      where: {
        organizationId: orgA.org.id,
        action: 'DELETE',
        actorEmail: actor.email,
      },
    });
    expect(audit).not.toBeNull();
    expect(audit?.organizationName).toBe(orgA.org.name);
  });

  test('rejects a scheduled deletion date in the past', async () => {
    const fixture = await createOrgFixture('past-schedule');
    await expect(
      scheduleOrganizationDeletion({
        organizationId: fixture.org.id,
        actor,
        confirmation: fixture.org.name,
        scheduledFor: new Date(Date.now() - 60_000),
        actorMembershipOrganizationId: null,
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('due scheduled deletion runs and a cancelled schedule does not', async () => {
    const due = await createOrgFixture('due-schedule');
    const cancelled = await createOrgFixture('cancelled-schedule');

    await scheduleOrganizationDeletion({
      organizationId: due.org.id,
      actor,
      confirmation: due.org.name,
      scheduledFor: new Date(Date.now() + 60_000),
      actorMembershipOrganizationId: null,
    });
    await prisma.organizationDeletionSchedule.update({
      where: { organizationId: due.org.id },
      data: { scheduledFor: new Date(Date.now() - 60_000) },
    });

    await scheduleOrganizationDeletion({
      organizationId: cancelled.org.id,
      actor,
      confirmation: cancelled.org.name,
      scheduledFor: new Date(Date.now() + 60_000),
      actorMembershipOrganizationId: null,
    });
    await cancelOrganizationDeletion({
      organizationId: cancelled.org.id,
      actor,
    });
    await prisma.organizationDeletionSchedule.update({
      where: { organizationId: cancelled.org.id },
      data: { scheduledFor: new Date(Date.now() - 60_000) },
    });

    const result = await executeDueOrganizationDeletions(new Date());
    expect(result.executed).toContain(due.org.id);
    expect(result.executed).not.toContain(cancelled.org.id);
    expect(
      await prisma.organization.findUnique({ where: { id: due.org.id } })
    ).toBeNull();
    expect(
      await prisma.organization.findUnique({ where: { id: cancelled.org.id } })
    ).not.toBeNull();

    const audit = await prisma.organizationDataAudit.findFirst({
      where: {
        organizationId: due.org.id,
        action: 'DELETE',
        actorEmail: actor.email,
      },
    });
    expect(audit).not.toBeNull();
    const schedule = await prisma.organizationDeletionSchedule.findUnique({
      where: { organizationId: due.org.id },
    });
    expect(schedule?.status).toBe('COMPLETED');
  });

  test('deletion removes lesson-planner courses and their groups', async () => {
    const fixture = await createOrgFixture('planner');
    const course = await prisma.lessonPlanCourse.create({
      data: {
        membershipId: fixture.teacher.id,
        name: 'Planner course',
      },
    });
    const group = await prisma.lessonPlanUnitGroup.create({
      data: {
        courseId: course.id,
        title: 'Unit group',
      },
    });

    await deleteOrganizationData({
      organizationId: fixture.org.id,
      actor,
      confirmation: fixture.org.name,
      actorMembershipOrganizationId: null,
    });

    expect(
      await prisma.lessonPlanCourse.findUnique({ where: { id: course.id } })
    ).toBeNull();
    expect(
      await prisma.lessonPlanUnitGroup.findUnique({ where: { id: group.id } })
    ).toBeNull();
  });

  test('deletion removes Google Drive refresh tokens for users removed with the organization', async () => {
    const fixture = await createOrgFixture('drive');
    await prisma.googleDriveGrant.create({
      data: {
        userId: fixture.teacherUser.id,
        refreshToken: 'encrypted-refresh-token',
        scope: 'https://www.googleapis.com/auth/drive.file',
      },
    });

    await deleteOrganizationData({
      organizationId: fixture.org.id,
      actor,
      confirmation: fixture.org.name,
      actorMembershipOrganizationId: null,
    });

    expect(
      await prisma.googleDriveGrant.findUnique({
        where: { userId: fixture.teacherUser.id },
      })
    ).toBeNull();
  });

  test('deleting an organization does not cascade into another organization assignment that uses its assignment type', async () => {
    const owner = await createOrgFixture('type-owner');
    const borrower = await createOrgFixture('type-borrower');
    const sharedType = await prisma.assignmentType.create({
      data: {
        title: `${prefix} shared type`,
        position: 9001,
        ownerOrgId: owner.org.id,
      },
    });
    createdAssignmentTypeIds.push(sharedType.id);
    const borrowedAssignment = await prisma.assignment.create({
      data: {
        assignmentTypeId: sharedType.id,
        title: 'Borrowed essay',
        prompt: 'Keep this assignment.',
      },
    });
    await prisma.classAssignment.create({
      data: {
        assignmentId: borrowedAssignment.id,
        classId: borrower.klass.id,
      },
    });
    await prisma.organizationAssignmentType.create({
      data: {
        organizationId: borrower.org.id,
        assignmentTypeId: sharedType.id,
      },
    });

    await deleteOrganizationData({
      organizationId: owner.org.id,
      actor,
      confirmation: owner.org.name,
      actorMembershipOrganizationId: null,
    });

    expect(
      await prisma.assignment.findUnique({
        where: { id: borrowedAssignment.id },
      })
    ).not.toBeNull();
    expect(
      await prisma.assignmentType.findUnique({ where: { id: sharedType.id } })
    ).not.toBeNull();
    expect(
      await prisma.organization.findUnique({ where: { id: borrower.org.id } })
    ).not.toBeNull();
  });
});
