import type { Prisma } from '@app/prisma';
import { prisma } from '~/utils/db.server';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH =
  'Type the organization name to confirm this action.';

export type OrganizationPrivacyActor = {
  id: string;
  email: string | null;
};

export function canExportOrDeleteOrganization(input: {
  actor: { isAdmin: boolean; isSuperAdmin: boolean };
}) {
  return input.actor.isSuperAdmin === true;
}

export function assertOrganizationPrivacyConfirmation(input: {
  organizationName: string;
  confirmation: string;
}) {
  if (input.confirmation !== input.organizationName) {
    throw new Error(ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH);
  }
}

async function loadOrganizationOrThrow(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
      plan: true,
      planActivatedAt: true,
      planExpiresAt: true,
      accessExpiresAt: true,
      numOfStudentSeats: true,
      numOfTeacherSeats: true,
      reporterEnabled: true,
      classInsightsEnabled: true,
      writingPracticeEnabled: true,
      submissionActivityEnabled: true,
      apHistoryEnabled: true,
      revisionFlowEnabled: true,
      collaborativeDraftsEnabled: true,
      studentDocumentSharingEnabled: true,
    },
  });
  if (!organization) {
    throw new Response('Not Found', { status: 404 });
  }
  return organization;
}

async function writeAudit(
  db: DbClient,
  input: {
    actor: OrganizationPrivacyActor;
    organizationId: string;
    organizationName: string;
    action: 'EXPORT' | 'SCHEDULE_DELETION' | 'CANCEL_DELETION' | 'DELETE';
    details?: Record<string, unknown>;
  }
) {
  await db.organizationDataAudit.create({
    data: {
      actorUserId: input.actor.id,
      actorEmail: input.actor.email ?? '',
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      action: input.action,
      details: input.details
        ? (input.details as Prisma.InputJsonValue)
        : undefined,
    },
  });
}

async function assertDeletionGuards(
  db: DbClient,
  input: {
    organizationId: string;
    actorMembershipOrganizationId: string | null;
  }
) {
  if (input.actorMembershipOrganizationId === input.organizationId) {
    throw new Response('Cannot delete organization you are assigned to it', {
      status: 400,
    });
  }
  const totalOrganizations = await db.organization.count();
  if (totalOrganizations <= 1) {
    throw new Response('Cannot delete the only organization', { status: 400 });
  }
}

async function requesterMembershipOrganizationId(
  db: DbClient,
  actorUserId: string | null,
  organizationId: string
) {
  if (!actorUserId) return null;
  const membership = await db.orgMembership.findFirst({
    where: { userId: actorUserId, organizationId, isActive: true },
    select: { organizationId: true },
  });
  return membership?.organizationId ?? null;
}

export async function exportOrganizationData(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
}) {
  const organization = await loadOrganizationOrThrow(input.organizationId);

  const [
    schools,
    memberships,
    invitations,
    assignmentTypes,
    studentLicenses,
  ] = await Promise.all([
    prisma.school.findMany({
      where: { organizationId: organization.id },
      select: {
        id: true,
        name: true,
        code: true,
        createdAt: true,
        classes: {
          select: {
            id: true,
            title: true,
            code: true,
            schoolYear: true,
            period: true,
            grade: true,
            isArchived: true,
            createdAt: true,
            classAssignments: {
              select: {
                id: true,
                dueAt: true,
                postAt: true,
                assignment: {
                  select: {
                    id: true,
                    title: true,
                    prompt: true,
                    assignmentTypeId: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.orgMembership.findMany({
      where: { organizationId: organization.id },
      select: {
        id: true,
        role: true,
        isOrgOwner: true,
        isActive: true,
        school: true,
        grade: true,
        period: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            username: true,
          },
        },
      },
    }),
    prisma.invitation.findMany({
      where: { organizationId: organization.id },
      select: {
        id: true,
        type: true,
        target: true,
        expiresAt: true,
        createdAt: true,
        studentClassId: true,
        schoolId: true,
      },
    }),
    prisma.assignmentType.findMany({
      where: { ownerOrgId: organization.id },
      select: {
        id: true,
        title: true,
        description: true,
        archivedAt: true,
      },
    }),
    prisma.studentLicense.findMany({
      where: { organizationId: organization.id },
      select: {
        id: true,
        membershipId: true,
        cohort: true,
        status: true,
        source: true,
        validUntil: true,
        paidAt: true,
        revokedAt: true,
      },
    }),
  ]);

  const membershipIds = memberships.map((membership) => membership.id);
  const classAssignmentIds = schools.flatMap((school) =>
    school.classes.flatMap((klass) =>
      klass.classAssignments.map((classAssignment) => classAssignment.id)
    )
  );

  const documents = await prisma.document.findMany({
    where: {
      OR: [
        { membershipId: { in: membershipIds } },
        { classAssignmentId: { in: classAssignmentIds } },
        { teacherPreviewClassAssignmentId: { in: classAssignmentIds } },
      ],
    },
    select: {
      id: true,
      title: true,
      text: true,
      html: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
      archivedAt: true,
      membershipId: true,
      assignmentId: true,
      classAssignmentId: true,
      assignmentTypeId: true,
    },
  });

  const submissions = await prisma.submission.findMany({
    where: { documentId: { in: documents.map((document) => document.id) } },
    select: {
      id: true,
      documentId: true,
      title: true,
      text: true,
      html: true,
      submittedAt: true,
      score: true,
      feedback: true,
      rubricScores: true,
      overallScore: true,
      overallComment: true,
      numericPercentage: true,
      letterGrade: true,
      gradedAt: true,
      releasedAt: true,
      archivedAt: true,
      unsubmittedAt: true,
      comments: {
        select: {
          id: true,
          content: true,
          excerpt: true,
          createdAt: true,
          membershipId: true,
        },
      },
    },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    organization,
    schools: schools.map(({ classes, ...school }) => school),
    classes: schools.flatMap((school) =>
      school.classes.map(({ classAssignments, ...klass }) => ({
        ...klass,
        schoolId: school.id,
      }))
    ),
    classAssignments: schools.flatMap((school) =>
      school.classes.flatMap((klass) =>
        klass.classAssignments.map((classAssignment) => ({
          ...classAssignment,
          classId: klass.id,
        }))
      )
    ),
    memberships,
    invitations,
    assignmentTypes,
    documents,
    submissions,
    studentLicenses,
  };

  await writeAudit(prisma, {
    actor: input.actor,
    organizationId: organization.id,
    organizationName: organization.name,
    action: 'EXPORT',
    details: {
      membershipCount: memberships.length,
      documentCount: documents.length,
      submissionCount: submissions.length,
    },
  });

  return payload;
}

export async function scheduleOrganizationDeletion(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
  confirmation: string;
  scheduledFor: Date;
  actorMembershipOrganizationId: string | null;
}) {
  const organization = await loadOrganizationOrThrow(input.organizationId);
  assertOrganizationPrivacyConfirmation({
    organizationName: organization.name,
    confirmation: input.confirmation,
  });
  await assertDeletionGuards(prisma, input);

  if (Number.isNaN(input.scheduledFor.getTime())) {
    throw new Response('A valid deletion date is required', { status: 400 });
  }
  if (input.scheduledFor.getTime() <= Date.now()) {
    throw new Response('Scheduled deletion must be in the future', {
      status: 400,
    });
  }

  const schedule = await prisma.organizationDeletionSchedule.upsert({
    where: { organizationId: organization.id },
    create: {
      organizationId: organization.id,
      organizationName: organization.name,
      requestedByUserId: input.actor.id,
      requestedByEmail: input.actor.email ?? '',
      scheduledFor: input.scheduledFor,
      status: 'PENDING',
    },
    update: {
      organizationName: organization.name,
      requestedByUserId: input.actor.id,
      requestedByEmail: input.actor.email ?? '',
      scheduledFor: input.scheduledFor,
      status: 'PENDING',
      completedAt: null,
      cancelledAt: null,
    },
  });

  await writeAudit(prisma, {
    actor: input.actor,
    organizationId: organization.id,
    organizationName: organization.name,
    action: 'SCHEDULE_DELETION',
    details: { scheduledFor: input.scheduledFor.toISOString() },
  });

  return schedule;
}

export async function cancelOrganizationDeletion(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
}) {
  const organization = await loadOrganizationOrThrow(input.organizationId);
  const existing = await prisma.organizationDeletionSchedule.findUnique({
    where: { organizationId: organization.id },
  });
  if (!existing || existing.status !== 'PENDING') {
    throw new Response('No pending deletion is scheduled', { status: 400 });
  }

  const schedule = await prisma.organizationDeletionSchedule.update({
    where: { organizationId: organization.id },
    data: {
      status: 'CANCELLED',
      cancelledAt: new Date(),
    },
  });

  await writeAudit(prisma, {
    actor: input.actor,
    organizationId: organization.id,
    organizationName: organization.name,
    action: 'CANCEL_DELETION',
  });

  return schedule;
}

async function deleteOrganizationOwnedRows(
  db: DbClient,
  organizationId: string
) {
  const memberships = await db.orgMembership.findMany({
    where: { organizationId },
    select: { id: true, userId: true },
  });
  const membershipIds = memberships.map((membership) => membership.id);
  const userIds = [...new Set(memberships.map((membership) => membership.userId))];
  const schools = await db.school.findMany({
    where: { organizationId },
    select: { id: true },
  });
  const schoolIds = schools.map((school) => school.id);
  const classes = await db.class.findMany({
    where: { schoolId: { in: schoolIds } },
    select: { id: true },
  });
  const classIds = classes.map((klass) => klass.id);
  const classAssignments = await db.classAssignment.findMany({
    where: { classId: { in: classIds } },
    select: { id: true, assignmentId: true },
  });
  const classAssignmentIds = classAssignments.map((row) => row.id);
  const assignmentIds = [
    ...new Set(classAssignments.map((row) => row.assignmentId)),
  ];

  const documents = await db.document.findMany({
    where: {
      OR: [
        { membershipId: { in: membershipIds } },
        { classAssignmentId: { in: classAssignmentIds } },
        { teacherPreviewClassAssignmentId: { in: classAssignmentIds } },
      ],
    },
    select: { id: true },
  });
  const documentIds = documents.map((document) => document.id);

  await db.studentLicense.deleteMany({ where: { organizationId } });
  await db.submissionActivity.deleteMany({ where: { organizationId } });
  if (documentIds.length > 0) {
    await db.submission.deleteMany({
      where: { documentId: { in: documentIds } },
    });
    await db.documentGroup.deleteMany({
      where: {
        OR: [
          { documentId: { in: documentIds } },
          { classAssignmentId: { in: classAssignmentIds } },
        ],
      },
    });
    await db.document.deleteMany({ where: { id: { in: documentIds } } });
  } else if (classAssignmentIds.length > 0) {
    await db.documentGroup.deleteMany({
      where: { classAssignmentId: { in: classAssignmentIds } },
    });
  }

  if (classAssignmentIds.length > 0) {
    await db.classAssignment.deleteMany({
      where: { id: { in: classAssignmentIds } },
    });
  }
  if (assignmentIds.length > 0) {
    await db.assignment.deleteMany({
      where: {
        id: { in: assignmentIds },
        classAssignments: { none: {} },
      },
    });
  }
  if (classIds.length > 0) {
    await db.writingPracticeClassAssignment.deleteMany({
      where: { classId: { in: classIds } },
    });
    await db.class.deleteMany({ where: { id: { in: classIds } } });
  }
  if (schoolIds.length > 0) {
    await db.school.deleteMany({ where: { id: { in: schoolIds } } });
  }

  const ownedAssignmentTypes = await db.assignmentType.findMany({
    where: { ownerOrgId: organizationId },
    select: { id: true },
  });
  for (const assignmentType of ownedAssignmentTypes) {
    const [foreignAssignment, foreignDocument, foreignOrgGrant] =
      await Promise.all([
        db.assignment.findFirst({
          where: {
            assignmentTypeId: assignmentType.id,
            classAssignments: {
              some: {
                class: { school: { organizationId: { not: organizationId } } },
              },
            },
          },
          select: { id: true },
        }),
        db.document.findFirst({
          where: {
            assignmentTypeId: assignmentType.id,
            OR: [
              {
                membership: { organizationId: { not: organizationId } },
              },
              {
                classAssignment: {
                  class: { school: { organizationId: { not: organizationId } } },
                },
              },
            ],
          },
          select: { id: true },
        }),
        db.organizationAssignmentType.findFirst({
          where: {
            assignmentTypeId: assignmentType.id,
            organizationId: { not: organizationId },
          },
          select: { organizationId: true },
        }),
      ]);
    if (foreignAssignment || foreignDocument || foreignOrgGrant) {
      await db.assignmentType.update({
        where: { id: assignmentType.id },
        data: { ownerOrgId: null, ownerMembershipId: null },
      });
    } else {
      await db.assignmentType.delete({ where: { id: assignmentType.id } });
    }
  }

  if (membershipIds.length > 0) {
    await db.lessonPlanCourse.deleteMany({
      where: { membershipId: { in: membershipIds } },
    });
  }
  await db.orgMembership.deleteMany({ where: { organizationId } });
  await db.invitation.deleteMany({ where: { organizationId } });
  await db.freeTierApplication.updateMany({
    where: { organizationId },
    data: { organizationId: null },
  });

  for (const userId of userIds) {
    const remaining = await db.orgMembership.count({ where: { userId } });
    if (remaining > 0) continue;
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { isAdmin: true, isSuperAdmin: true },
    });
    if (!user || user.isAdmin || user.isSuperAdmin) continue;
    await db.googleDriveGrant.deleteMany({ where: { userId } });
    await db.signonIdentity.deleteMany({ where: { userId } });
    await db.session.deleteMany({ where: { userId } });
    await db.password.deleteMany({ where: { userId } });
    await db.user.delete({ where: { id: userId } });
  }

  await db.organization.delete({ where: { id: organizationId } });
}

async function performOrganizationDeletion(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
  actorMembershipOrganizationId: string | null;
}) {
  const organization = await loadOrganizationOrThrow(input.organizationId);
  await assertDeletionGuards(prisma, input);

  await prisma.$transaction(
    async (tx) => {
      await deleteOrganizationOwnedRows(tx, organization.id);
      await tx.organizationDeletionSchedule.updateMany({
        where: { organizationId: organization.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });
      await writeAudit(tx, {
        actor: input.actor,
        organizationId: organization.id,
        organizationName: organization.name,
        action: 'DELETE',
      });
    },
    { timeout: 120_000, maxWait: 15_000 }
  );

  return { deleted: true, organizationId: organization.id };
}

export async function deleteOrganizationData(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
  confirmation: string;
  actorMembershipOrganizationId: string | null;
}) {
  const organization = await loadOrganizationOrThrow(input.organizationId);
  assertOrganizationPrivacyConfirmation({
    organizationName: organization.name,
    confirmation: input.confirmation,
  });
  return performOrganizationDeletion(input);
}

export async function executeScheduledOrganizationDeletion(input: {
  organizationId: string;
  actor: OrganizationPrivacyActor;
  confirmation: string;
  actorMembershipOrganizationId: string | null;
  now?: Date;
}) {
  const schedule = await prisma.organizationDeletionSchedule.findUnique({
    where: { organizationId: input.organizationId },
  });
  if (!schedule || schedule.status !== 'PENDING') {
    throw new Response('No pending deletion is scheduled', { status: 400 });
  }
  const now = input.now ?? new Date();
  if (schedule.scheduledFor.getTime() > now.getTime()) {
    throw new Response('Scheduled deletion is not due yet', { status: 400 });
  }
  return deleteOrganizationData(input);
}

export async function executeDueOrganizationDeletions(now = new Date()) {
  const due = await prisma.organizationDeletionSchedule.findMany({
    where: {
      status: 'PENDING',
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: 'asc' },
  });

  const executed: string[] = [];
  const skipped: Array<{ organizationId: string; reason: string }> = [];

  for (const schedule of due) {
    const organization = await prisma.organization.findUnique({
      where: { id: schedule.organizationId },
      select: { id: true },
    });
    if (!organization) {
      await prisma.organizationDeletionSchedule.update({
        where: { organizationId: schedule.organizationId },
        data: { status: 'COMPLETED', completedAt: now },
      });
      skipped.push({
        organizationId: schedule.organizationId,
        reason: 'organization already deleted',
      });
      continue;
    }

    try {
      await performOrganizationDeletion({
        organizationId: schedule.organizationId,
        actor: {
          id: schedule.requestedByUserId ?? 'scheduled-organization-deletion',
          email: schedule.requestedByEmail,
        },
        actorMembershipOrganizationId: await requesterMembershipOrganizationId(
          prisma,
          schedule.requestedByUserId,
          schedule.organizationId
        ),
      });
      executed.push(schedule.organizationId);
    } catch (error) {
      skipped.push({
        organizationId: schedule.organizationId,
        reason: error instanceof Error ? error.message : 'deletion failed',
      });
    }
  }

  return { executed, skipped, dueCount: due.length };
}
