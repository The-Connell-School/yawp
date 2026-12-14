import { randomUUID } from 'node:crypto';
import type { Prisma } from '@app/prisma';
import { type ActionFunctionArgs, data as dataResponse } from 'react-router';
import { z } from 'zod';
import { dailyPagesEngagementPointValueError } from '~/domain/assignment-types/daily-pages-engagement-point-validation';
import {
  buildAssignmentCreateInputFromApHistoryEntry,
  buildAssignmentCreateInputFromCustomApHistory,
  getApHistoryLibraryEntryForSnapshot,
} from '~/domain/ap-history/library.server';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';
import { isApLangAssignmentTypeKind } from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { parseScoreStepEnabled } from '~/domain/ap-lang/score-step';
import { SOURCE_PACKETS_FLAG } from '~/domain/feature-flags/feature-flags';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { resolveSourcePacketForNewAssignment } from '~/domain/source-packets/library';
import { sourcePacketAssignmentPrompt } from '~/domain/source-packets/source-packet';
import {
  DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL,
  parseGradingAssistantStrictnessLevel,
} from '~/domain/grading/grading-assistant-strictness';
import {
  AssignmentPromptAttachmentError,
  assignmentPromptAttachmentRequestTooLarge,
  deleteAssignmentPromptAttachment,
  uploadAssignmentPromptAttachment,
} from '~/domain/assignments/assignment-prompt-attachment.server';
import {
  SAVED_ASSIGNMENTS_ENABLED,
  saveAssignmentForReuse,
} from '~/domain/assignments/saved-assignments.server';
import { isAssignmentTypeAvailableForEveryScope } from '~/utils/assignment-type-access.server';
import { autoArrangeNewAssignment } from '~/domain/collaboration/auto-arrange.server';
import { groupSetupNextStep } from '~/domain/collaboration/next-step';
import { createAssignmentDeployedToClasses } from '~/utils/assignment-deployment.server';
import { formatClassLabel } from '~/utils/class-display';
import { parseCalendarDate } from '~/utils/calendar-date';
import { FreeClassroomAssignmentQuotaError } from '~/utils/assignment-quota.server';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import {
  safeDomainErrorTextForClientResponse,
  safeErrorTextForClientResponse,
} from '~/utils/server-error-request-context.server';
import {
  DEFAULT_ASSIGNMENT_POINT_VALUE,
  parseAssignmentGradingIntent,
  parseAssignmentRubricOverrides,
} from '~/utils/assignment-grading-intent.server';
import {
  parseAssignmentCollaboration,
  resolveCollaborationForAssignmentCreate,
} from '~/utils/assignment-collaboration.server';
import { parseAssignmentTutorEnabled } from '~/utils/assignment-tutor-enabled.server';
import { parseAssignmentGrammarGrading } from '~/utils/assignment-grammar-grading.server';
import {
  exitTicketGradingModeFor,
  resolveAssignmentPrompt,
} from '~/utils/assignment-exit-ticket.server';

async function classLabelsForDeploy(classIds: string[]) {
  const classRows = await prisma.class.findMany({
    where: { id: { in: classIds } },
    select: { grade: true, period: true, title: true },
    orderBy: [{ grade: 'asc' }, { period: 'asc' }],
  });
  return classRows.map((row) => formatClassLabel(row));
}

export async function action({ request }: ActionFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);

  if (profile.role !== 'TEACHER') {
    return dataResponse(
      { success: false, message: 'Only teachers can create assignments.' },
      { status: 403 }
    );
  }

  if (assignmentPromptAttachmentRequestTooLarge(request)) {
    return dataResponse(
      { success: false, message: 'PDF is too large. Maximum size is 10 MB.' },
      { status: 413 }
    );
  }

  const formData = await request.formData();
  const { guardTeachingFormAction } = await import(
    '~/domain/free-tier/teaching-approval-required.server'
  );
  const teachingBlocked = await guardTeachingFormAction(request, userId, formData);
  if (teachingBlocked) return teachingBlocked;

  const intent = formData.get('intent')?.toString();
  if (intent !== 'create-assignment') {
    return dataResponse(
      { success: false, message: 'Unsupported action.' },
      { status: 400 }
    );
  }

  const assignmentTypeId = formData.get('assignmentTypeId')?.toString();
  const classIds = formData
    .getAll('classIds')
    .map((value) => value.toString())
    .filter(Boolean);
  const titleRaw = formData.get('title')?.toString() ?? '';
  const promptRaw = formData.get('prompt')?.toString() ?? '';
  const apHistoryLibraryEntryIdRaw =
    formData.get('apHistoryLibraryEntryId')?.toString() ?? '';
  const strictnessRaw = formData.get('gradingAssistantStrictnessLevel');
  const sourcePacketEntryId =
    formData.get('sourcePacketEntryId')?.toString().trim() ?? '';

  const prompt = promptRaw.trim();
  const parsedTitle = (await import('~/utils/assignment-title-validation'))
    .parseRequiredAssignmentTitle(titleRaw);
  if (!parsedTitle.ok) {
    return dataResponse(
      { success: false, message: parsedTitle.message },
      { status: 400 }
    );
  }
  const title = parsedTitle.title;
  const apHistoryLibraryEntryId = apHistoryLibraryEntryIdRaw.trim();
  const postedStrictnessLevel = strictnessRaw
    ? parseGradingAssistantStrictnessLevel(strictnessRaw)
    : DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL;

  if (!assignmentTypeId) {
    return dataResponse(
      { success: false, message: 'Assignment type is required.' },
      { status: 400 }
    );
  }
  if (classIds.length === 0) {
    return dataResponse(
      { success: false, message: 'At least one class is required.' },
      { status: 400 }
    );
  }
  if (!postedStrictnessLevel) {
    return dataResponse(
      {
        success: false,
        message: 'Grading assistant strictness level is invalid.',
      },
      { status: 400 }
    );
  }

  const tutorEnabledResult = parseAssignmentTutorEnabled(formData);
  if (!tutorEnabledResult.success) {
    return dataResponse(
      { success: false, message: tutorEnabledResult.message },
      { status: 400 }
    );
  }
  const tutorEnabled = tutorEnabledResult.value;

  const grammarGradingResult = parseAssignmentGrammarGrading(formData);
  if (!grammarGradingResult.success) {
    return dataResponse(
      { success: false, message: grammarGradingResult.message },
      { status: 400 }
    );
  }
  const grammarGradingEnabled = grammarGradingResult.value;

  // Daily Pages paragraph type and writing time were removed before release.
  // Anything a client still sends for either (`paragraphMode`,
  // `writingTimeMinutes`) is ignored, never rejected, and nothing is stored.

  const collaborationResult = parseAssignmentCollaboration(formData);
  if (!collaborationResult.success) {
    return dataResponse(
      { success: false, message: collaborationResult.message },
      { status: 400 }
    );
  }

  // Optional deployment dates (applied to each selected class)
  let postAt: Date | null = null;
  let dueAt: Date | null = null;
  const postAtRaw = formData.get('postAt')?.toString()?.trim() ?? '';
  const dueAtRaw = formData.get('dueAt')?.toString()?.trim() ?? '';
  if (postAtRaw) {
    const parsed = parseCalendarDate(postAtRaw);
    if (!parsed.ok) {
      return dataResponse(
        {
          success: false,
          message:
            parsed.message === 'The date is invalid.'
              ? 'The post date is invalid.'
              : parsed.message,
        },
        { status: 400 }
      );
    }
    postAt = parsed.date;
  }
  if (dueAtRaw) {
    const parsed = parseCalendarDate(dueAtRaw);
    if (!parsed.ok) {
      return dataResponse(
        {
          success: false,
          message:
            parsed.message === 'The date is invalid.'
              ? 'The due date is invalid.'
              : parsed.message,
        },
        { status: 400 }
      );
    }
    dueAt = parsed.date;
  }

  const classes = await prisma.class.findMany({
    where: {
      id: { in: classIds },
      teachers: { some: { id: profile.id } },
      isArchived: false,
    },
    select: {
      id: true,
      school: {
        select: {
          id: true,
          organizationId: true,
        },
      },
    },
  });

  if (classes.length !== new Set(classIds).size) {
    return dataResponse(
      { success: false, message: 'One or more classes are unavailable.' },
      { status: 404 }
    );
  }

  const rubricOverrides = parseAssignmentRubricOverrides(formData);
  if (!rubricOverrides.success) {
    return dataResponse(
      { success: false, message: rubricOverrides.message },
      { status: 400 }
    );
  }

  const assignmentTypeAvailable = await isAssignmentTypeAvailableForEveryScope({
    assignmentTypeId,
    scopes: classes.map((klass) => ({
      organizationId: klass.school.organizationId,
      schoolId: klass.school.id,
      teacherProfileId: profile.id,
    })),
  });

  const assignmentType = await prisma.assignmentType.findFirst({
    where: {
      id: assignmentTypeId,
      archivedAt: null,
    },
    select: {
      id: true,
      title: true,
      systemKey: true,
      kind: true,
      collaborationSupported: true,
      rubric: { select: { name: true, schemaJson: true } },
    },
  });

  if (!assignmentTypeAvailable || !assignmentType) {
    return dataResponse(
      {
        success: false,
        message: 'Selected assignment type is not available.',
      },
      { status: 400 }
    );
  }

  // AP Lang grades at one standard level, the AP scale (Brian, Dec 10): no
  // Beginner or Advanced shift, for all three AP Lang types.
  const gradingAssistantStrictnessLevel = isApLangAssignmentTypeKind(
    assignmentType.kind
  )
    ? 'intermediate'
    : postedStrictnessLevel;

  // Sources a student reads beside the essay, copied from the library so a
  // later library edit never changes a class's assignment. Flag off: ignored.
  const sourcePacketResolution = resolveSourcePacketForNewAssignment({
    entryId: sourcePacketEntryId,
    assignmentTypeKind: assignmentType.kind,
    enabled: sourcePacketEntryId
      ? await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, profile.organization?.id)
      : false,
  });
  if (sourcePacketResolution.kind === 'error') {
    return dataResponse(
      { success: false, message: sourcePacketResolution.message },
      { status: 400 }
    );
  }
  const sourcePacketData =
    sourcePacketResolution.kind === 'packet'
      ? {
          sourcePacket:
            sourcePacketResolution.packet as unknown as Prisma.InputJsonValue,
        }
      : {};

  const gradingIntent = parseAssignmentGradingIntent(formData, {
    kind: assignmentType.kind,
    rubricName: assignmentType.rubric?.name ?? null,
  });
  if (!gradingIntent.success) {
    return dataResponse(
      { success: false, message: gradingIntent.message },
      { status: 400 }
    );
  }

  // Read once the type is known: a quick-builder exit ticket is always graded
  // in bands, whatever mode the form carried.
  const rubricOverrideData = {
    ...(formData.has('rubricTotalPoints')
      ? { rubricTotalPoints: rubricOverrides.data.rubricTotalPoints }
      : {}),
    ...(formData.has('gradingMode')
      ? {
          gradingMode: exitTicketGradingModeFor({
            assignmentTypeKind: assignmentType.kind,
            formData,
            gradingMode: rubricOverrides.data.gradingMode,
          }),
        }
      : {}),
  };
  if (gradingIntent?.success && gradingIntent.data.submitForGrade) {
    const pointValue = gradingIntent.data.pointValue;
    if (pointValue != null) {
      const engagementError = dailyPagesEngagementPointValueError({
        kind: assignmentType.kind,
        rubricName: assignmentType.rubric?.name ?? null,
        pointValue,
      });
      if (engagementError) {
        return dataResponse(
          { success: false, message: engagementError },
          { status: 400 }
        );
      }
    }
  }

  const collaboration = resolveCollaborationForAssignmentCreate(
    collaborationResult.value
  );

  if (collaboration.collaborationEnabled) {
    const emptyClass = await prisma.class.findFirst({
      where: { id: { in: classIds }, students: { none: {} } },
      select: { id: true },
    });
    if (emptyClass) {
      return dataResponse(
        {
          success: false,
          message:
            'Add students to every selected class before creating a collaborative assignment.',
        },
        { status: 400 }
      );
    }
  }

  const deployClassIds = classes.map((klass) => klass.id);

  if (assignmentType.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY) {

    if (formData.get('apHistoryMode')?.toString() === 'custom') {
      const parsed = parseCustomApHistoryPayload(formData);
      if (!parsed.success) {
        return dataResponse(
          { success: false, message: parsed.message },
          { status: 400 }
        );
      }

      const createdCustomApAssignment = await createAssignmentDeployedToClasses({
        data: buildAssignmentCreateInputFromCustomApHistory({
          assignmentTypeId: assignmentType.id,
          title,
          gradingAssistantStrictnessLevel,
          custom: { key: `custom-${randomUUID()}`, ...parsed.data },
        }),
        classIds: deployClassIds,
      });

      return dataResponse({
        success: true,
        message: 'Assignment created and applied to classes.',
        assignmentId: createdCustomApAssignment.id,
      });
    }

    if (!apHistoryLibraryEntryId) {
      return dataResponse(
        { success: false, message: 'AP History library entry is required.' },
        { status: 400 }
      );
    }

    const entry = await getApHistoryLibraryEntryForSnapshot({
      assignmentTypeId: assignmentType.id,
      externalKey: apHistoryLibraryEntryId,
    });
    if (!entry) {
      return dataResponse(
        { success: false, message: 'AP History library entry is unavailable.' },
        { status: 400 }
      );
    }

    const createdApAssignment = await createAssignmentDeployedToClasses({
      data: {
        ...buildAssignmentCreateInputFromApHistoryEntry({
          assignmentTypeId: assignmentType.id,
          title,
          entry,
          gradingAssistantStrictnessLevel,
        }),
        tutorEnabled,
        grammarGradingEnabled,
        ...rubricOverrideData,
        ...collaboration,
      },
      classIds: deployClassIds,
      deployment: { postAt, dueAt },
    });

    let nextStep: ReturnType<typeof groupSetupNextStep> = null;
    if (collaboration.collaborationEnabled) {
      await autoArrangeNewAssignment({
        assignmentId: createdApAssignment.id,
        mode: collaboration.collaborationGroupMode,
        groupSize: collaboration.collaborationGroupSize,
      });

      const deployments = await prisma.classAssignment.findMany({
        where: { assignmentId: createdApAssignment.id },
        orderBy: { createdAt: 'asc' },
        select: { id: true, classId: true },
      });
      nextStep = groupSetupNextStep({
        assignmentId: createdApAssignment.id,
        collaborationEnabled: true,
        deployments: deployments.map((deployment) => ({
          classAssignmentId: deployment.id,
          classId: deployment.classId,
        })),
      });
    }

    return dataResponse({
      success: true,
      message: 'Assignment created and applied to classes.',
      nextStep,
      assignmentId: createdApAssignment.id,
    });
  }

  // Exit tickets do not carry a teacher-written prompt. The teacher answered
  // the form instead, and the prompt is composed from those answers here —
  // not taken from the request — so what a student reads is the product's
  // wording. Every other assignment type keeps the prompt it posted.
  const resolvedPrompt = resolveAssignmentPrompt({
    assignmentTypeKind: assignmentType.kind,
    postedPrompt:
      prompt ||
      (sourcePacketResolution.kind === 'packet'
        ? sourcePacketAssignmentPrompt(sourcePacketResolution.packet)
        : prompt),
    formData,
  });
  if (!resolvedPrompt.success) {
    return dataResponse(
      { success: false, message: resolvedPrompt.message },
      { status: 400 }
    );
  }
  const assignmentPrompt = resolvedPrompt.prompt;
  const exitTicketConfigJson =
    resolvedPrompt.exitTicketConfigJson as Prisma.InputJsonValue | null;

  if (!assignmentPrompt) {
    return dataResponse(
      { success: false, message: 'Prompt is required.' },
      { status: 400 }
    );
  }

  const promptAttachment = formData.get('promptAttachment');
  let promptAttachmentData:
    | Awaited<ReturnType<typeof uploadAssignmentPromptAttachment>>
    | undefined;
  if (promptAttachment instanceof File && promptAttachment.size > 0) {
    try {
      promptAttachmentData =
        await uploadAssignmentPromptAttachment(promptAttachment);
    } catch (error) {
      if (error instanceof AssignmentPromptAttachmentError) {
        return dataResponse(
          {
            success: false,
            message: safeDomainErrorTextForClientResponse(
              error,
              'Could not upload that PDF. Please try another file.',
            ),
          },
          { status: 400 }
        );
      }
      throw error;
    }
  }

  let nextStep: ReturnType<typeof groupSetupNextStep> = null;
  let createdAssignment: Awaited<
    ReturnType<typeof createAssignmentDeployedToClasses>
  > | null = null;

  try {
    createdAssignment = await createAssignmentDeployedToClasses({
      data: {
        assignmentTypeId: assignmentType.id,
        title,
        prompt: assignmentPrompt,
        gradingAssistantStrictnessLevel,
        ...rubricOverrideData,
        tutorEnabled,
        grammarGradingEnabled,
        ...collaboration,
        ...promptAttachmentData,
        ...(exitTicketConfigJson ? { exitTicketConfigJson } : {}),
        ...sourcePacketData,
        // Only AP Lang has a Score my Essay step to turn off (Brian, Dec 11).
        ...(isApLangAssignmentTypeKind(assignmentType.kind)
          ? { scoreStepEnabled: parseScoreStepEnabled(formData) }
          : {}),
        ...(gradingIntent?.success
          ? {
              submitForGrade: gradingIntent.data.submitForGrade,
              pointValue: gradingIntent.data.pointValue,
            }
          : {}),
      },
      classIds: deployClassIds,
      deployment: { postAt, dueAt },
    });

    // "Group them for me" and "one doc for the whole class" describe an
    // arrangement completely, so it is formed now rather than making the
    // teacher press Shuffle to reach the answer they already chose. Nothing is
    // opened, so it stays editable.
    if (collaboration.collaborationEnabled) {
      await autoArrangeNewAssignment({
        assignmentId: createdAssignment.id,
        mode: collaboration.collaborationGroupMode,
        groupSize: collaboration.collaborationGroupSize,
      });

      // Creating is not the end of the job: students see nothing until groups
      // are opened, so the teacher is sent to finish it rather than left on
      // whatever page they started from with no sign anything is outstanding.
      const deployments = await prisma.classAssignment.findMany({
        where: { assignmentId: createdAssignment.id },
        orderBy: { createdAt: 'asc' },
        select: { id: true, classId: true },
      });
      nextStep = groupSetupNextStep({
        assignmentId: createdAssignment.id,
        collaborationEnabled: true,
        deployments: deployments.map((deployment) => ({
          classAssignmentId: deployment.id,
          classId: deployment.classId,
        })),
      });
    }
  } catch (error) {
    if (promptAttachmentData?.promptAttachmentKey) {
      await deleteAssignmentPromptAttachment(
        promptAttachmentData.promptAttachmentKey
      ).catch(() => {});
    }
    if (error instanceof FreeClassroomAssignmentQuotaError) {
      return dataResponse(
        {
          success: false,
          message: safeDomainErrorTextForClientResponse(
            error,
            'This assignment type is not available on your plan.',
          ),
        },
        { status: 403 }
      );
    }
    return dataResponse(
      {
        success: false,
        message: safeErrorTextForClientResponse(
          error,
          'Could not create the assignment. Please try again.',
        ),
      },
      { status: 500 }
    );
  }

  // "My Saved Assignments": keep the configuration so the teacher can push the
  // same assignment again later. The classes already have the assignment by
  // this point, so a failed save is reported alongside the success rather than
  // rolling the creation back.
  const saveForReuse =
    SAVED_ASSIGNMENTS_ENABLED &&
    formData.get('saveForReuse')?.toString() === 'true';
  if (saveForReuse) {
    try {
      await saveAssignmentForReuse({
        membershipId: profile.id,
        assignmentTypeId: assignmentType.id,
        title: title ?? '',
        prompt: assignmentPrompt,
        submitForGrade: gradingIntent?.success
          ? gradingIntent.data.submitForGrade
          : true,
        // Mirrors the assignment that was just created: no grading fields on
        // the form means submitted for a grade at the default point value.
        pointValue: gradingIntent?.success
          ? gradingIntent.data.pointValue
          : DEFAULT_ASSIGNMENT_POINT_VALUE,
        gradingAssistantStrictnessLevel,
        tutorEnabled,
        ...collaboration,
      });
    } catch {
      return dataResponse({
        success: true,
        message:
          'Assignment created and applied to classes, but it could not be saved for reuse.',
        nextStep,
        assignmentId: createdAssignment?.id,
        title: title ?? '',
        typeTitle: assignmentType.title,
        classLabels: await classLabelsForDeploy(deployClassIds),
      });
    }
  }

  return dataResponse({
    success: true,
    message: nextStep
      ? 'Assignment created. Students cannot see it until you finalize groups.'
      : 'Assignment created and applied to classes.',
    nextStep,
    assignmentId: createdAssignment?.id,
    title: title ?? '',
    typeTitle: assignmentType.title,
    classLabels: await classLabelsForDeploy(deployClassIds),
  });
}

const CustomApHistorySourceSchema = z.object({
  position: z.number().int().positive(),
  title: z.string().trim().min(1),
  attribution: z.string().trim().min(1),
  body: z.string().trim().min(1),
  caption: z.string().trim().nullish(),
  mediaType: z.enum(['text', 'image']).optional(),
  imageUrl: z.string().trim().nullish(),
  imageAlt: z.string().trim().nullish(),
  provenanceUrl: z.string().trim().nullish(),
});

const CustomApHistoryPayloadSchema = z.object({
  essayType: z.enum(['dbq', 'leq']),
  prompt: z.string().trim().min(1),
  period: z.string().trim().min(1),
  periodNumber: z.coerce.number().int().positive(),
  reasoningSkill: z.string().trim().min(1),
  timeMode: z.enum(['untimed', 'timed']),
  durationMinutes: z.coerce.number().int().positive(),
  sources: z.array(CustomApHistorySourceSchema).default([]),
});

type CustomApHistoryPayload = z.infer<typeof CustomApHistoryPayloadSchema>;

function parseCustomApHistoryPayload(
  formData: FormData
):
  | { success: true; data: CustomApHistoryPayload }
  | { success: false; message: string } {
  let sources: unknown = [];
  const sourcesRaw = formData.get('apHistorySourcesJson')?.toString();
  if (sourcesRaw) {
    try {
      sources = JSON.parse(sourcesRaw);
    } catch {
      return { success: false, message: 'Sources are not valid JSON.' };
    }
  }

  const result = CustomApHistoryPayloadSchema.safeParse({
    essayType: formData.get('essayType')?.toString(),
    prompt: formData.get('prompt')?.toString() ?? '',
    period: formData.get('period')?.toString(),
    periodNumber: formData.get('periodNumber')?.toString(),
    reasoningSkill: formData.get('reasoningSkill')?.toString(),
    timeMode: formData.get('timeMode')?.toString() ?? 'untimed',
    durationMinutes: formData.get('durationMinutes')?.toString() ?? '60',
    sources,
  });

  if (!result.success) {
    return {
      success: false,
      message:
        result.error.issues[0]?.message ??
        'Custom AP History input is invalid.',
    };
  }

  if (result.data.essayType === 'dbq' && result.data.sources.length === 0) {
    return { success: false, message: 'A DBQ needs at least one source.' };
  }

  return { success: true, data: result.data };
}
