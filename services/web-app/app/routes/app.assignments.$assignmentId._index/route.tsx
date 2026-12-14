import { currentClassInsightRows } from '~/domain/assignment-insights/class-insight-inputs.server';
import { useFreeAccountUsage } from '~/components/free-account-usage';
import {
  freeTierStandardPageBodyClassName,
  freeTierStandardPageShellClassName,
  useFreeTierStandardPageShell,
} from '~/components/free-tier/free-tier-teacher-page-chrome';
import { ExitTicketClassReadPanel } from '~/components/assignments/exit-ticket-class-read-panel';
import { buildExitTicketClassRead } from '~/domain/assignment-types/exit-ticket-class-read';
import { loadExitTicketResponses } from '~/domain/assignment-types/exit-ticket-class-read.server';
import { EXIT_TICKET_SEED_STEP } from '~/domain/lesson-planner/lesson-seed';
import { Prisma } from '@app/prisma';
import { isLessonPlannerEnabled } from '~/domain/feature-flags/feature-flags.server';
import { isExitTicketGradingV2RolloutEnabled } from '~/domain/assignment-types/exit-ticket-grading-v2-gate.server';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
  data as dataResponse,
  Link,
  redirect,
  useLoaderData,
  useNavigate,
  useLocation,
  useSearchParams,
} from 'react-router';
import { toCollaborationGroupMode } from '~/domain/assignments/collaboration';
import { AssignmentDetailHeaderActions } from '~/components/assignments/assignment-detail-header-actions';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { safeDomainErrorTextForClientResponse } from '~/utils/server-error-request-context.server';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { CaretLeftIcon } from '~/components/icons';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';
import { useNavigateToNewAssignmentPage } from '~/domain/free-tier/navigate-to-new-assignment-page';
import { AssignmentCreationSheet } from '~/components/assignments/assignment-creation-sheet';
import { TutorOffBadge } from '~/components/assignments/tutor-off-badge';
import { AssignmentTryItPill } from '~/components/assignments/assignment-try-it-pill';
import {
  DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL,
  parseGradingAssistantStrictnessLevel,
  type GradingAssistantStrictnessLevel,
} from '~/domain/grading/grading-assistant-strictness';
import { formatClassLabel } from '~/utils/class-display';
import {
  resolveTeacherSchoolYearScope,
  schoolYearWhere,
} from '~/utils/school-year-scope.server';
import { buildClassAssignmentStudentDocumentCountWhere } from '~/utils/class-assignment-scope';
import { dailyPagesEngagementPointValueError } from '~/domain/assignment-types/daily-pages-engagement-point-validation';
import { getAvailableAssignmentTypesForScopes } from '~/utils/assignment-type-access.server';
import {
  AssignmentSummarySheetContent,
  type AssignmentSummarySheetAssignment,
} from '../app.my-classes.$classId/assignment-summary-sheet';
import { mergeClassDocumentsViewPreferences } from '../app.my-classes.$classId/class-documents-view-preferences';
import type { ClassInsightSummary } from '~/domain/assignment-insights/class-insight-synthesis';
import {
  AssignmentPromptAttachmentError,
  assignmentPromptAttachmentRequestTooLarge,
  deleteAssignmentPromptAttachment,
  uploadAssignmentPromptAttachment,
} from '~/domain/assignments/assignment-prompt-attachment.server';
import {
  DEFAULT_ASSIGNMENT_POINT_VALUE,
  parseAssignmentGradingIntent,
  parseAssignmentRubricOverrides,
} from '~/utils/assignment-grading-intent.server';
import { parseAssignmentTutorEnabled } from '~/utils/assignment-tutor-enabled.server';
import { celebrationSoundData } from '~/utils/assignment-celebration-sound.server';
import {
  exitTicketGradingModeFor,
  resolveAssignmentPrompt,
} from '~/utils/assignment-exit-ticket.server';
import {
  isExitTicketAssignmentType,
  parseStoredExitTicketConfig,
} from '~/domain/assignment-types/exit-ticket';
import {
  createAssignmentDeployedToClasses,
  updateAssignmentInClassDeployment,
  AssignmentClassChangeError,
  changeAssignmentClasses,
} from '~/utils/assignment-deployment.server';
import { FreeClassroomAssignmentQuotaError } from '~/utils/assignment-quota.server';
import { isAssignmentTypeAvailableForEveryScope } from '~/utils/assignment-type-access.server';
import {
  getGrammarGradingAssignmentTypeIds,
  resolveAssignmentTypeGradingConfig,
} from '~/domain/assignment-types/assignment-type-grading-config.server';
import { assertNotRetiredApHistoryAssignmentType } from '~/utils/retired-ap-history-access.server';
import { DEV_PANEL_DISMISS_EVENT } from '~/utils/dev-panel-dismiss-event';
import { prepareAppShellForRadixSheet } from '~/utils/radix-scroll-lock-cleanup';

/**
 * Page chrome the class route used to provide while this page was nested
 * inside it: the scroll container and the centered, padded column. Kept
 * identical to `app.my-classes.$classId` so drilling in doesn't shift the
 * content's width or gutters.
 */
function PageShell({ children }: { children: ReactNode }) {
  const teacherPageShell = useFreeTierStandardPageShell();
  if (teacherPageShell) {
    return (
      <section className={freeTierStandardPageShellClassName()}>
        <div className={freeTierStandardPageBodyClassName()}>
          {children}
        </div>
      </section>
    );
  }
  return (
    <section className="no-scrollbar flex h-full w-full flex-col overflow-y-scroll">
      <div className="mx-auto w-full max-w-screen-xl px-3 py-3 pb-24 sm:px-5">
        {children}
      </div>
    </section>
  );
}

/**
 * Standalone assignment detail page. Deliberately not nested under the class
 * route: an assignment is opened from several places (the class page, the
 * cross-class My Assignments list), so it owns its data instead of reading a
 * parent class loader.
 *
 * One Assignment can be deployed to several classes, and the summary below is
 * class-scoped (documents, graded counts, class insight). The class comes from
 * `?classId=` when the caller knows it; otherwise this falls back to the
 * teacher's first deployment and offers a picker for the rest.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  if (profile.role !== 'TEACHER') {
    return redirect('/app');
  }

  const assignmentId = params.assignmentId!;
  const requestedClassId = new URL(request.url).searchParams.get('classId');
  const schoolYearScope = await resolveTeacherSchoolYearScope(
    request,
    profile.id
  );

  // Scoped to classes this teacher actually teaches, so the URL alone never
  // exposes another teacher's class.
  const deployments = await prisma.classAssignment.findMany({
    where: {
      assignmentId,
      class: { teachers: { some: { id: profile.id } } },
    },
    select: {
      id: true,
      postAt: true,
      dueAt: true,
      classId: true,
      class: {
        select: {
          id: true,
          grade: true,
          period: true,
          title: true,
          school: {
            select: {
              id: true,
              organizationId: true,
              organization: {
                select: {
                  classInsightsEnabled: true,
                },
              },
            },
          },
        },
      },
      assignment: {
        select: {
          id: true,
          title: true,
          prompt: true,
          promptAttachmentName: true,
          submitForGrade: true,
          pointValue: true,
          rubricTotalPoints: true,
          gradingMode: true,
          tutorEnabled: true,
          celebrationSoundEnabled: true,
          collaborationEnabled: true,
          collaborationGroupMode: true,
          collaborationGroupSize: true,
          gradingAssistantStrictnessLevel: true,
          exitTicketConfigJson: true,
          assignmentTypeId: true,
          assignmentType: {
            select: { id: true, title: true, systemKey: true, kind: true },
          },
        },
      },
      _count: { select: { documents: true } },
      documentGroups: { select: { openedAt: true } },
    },
    orderBy: [{ createdAt: 'asc' }],
  });

  if (deployments.length === 0) {
    return { found: false as const };
  }

  const active =
    deployments.find((deployment) => deployment.classId === requestedClassId) ??
    deployments[0];

  assertNotRetiredApHistoryAssignmentType(
    active.assignment.assignmentType.systemKey
  );

  const classInsightsEnabled =
    active.class.school.organization.classInsightsEnabled === true;

  const [insightRow, gradedCount, documentCount, assignmentTypes] =
    await Promise.all([
    classInsightsEnabled
      ? prisma.classAssignmentInsight.findUnique({
          where: { classAssignmentId: active.id },
          select: {
            status: true,
            submissionCount: true,
            generatedAt: true,
            summaryJson: true,
          },
        })
      : Promise.resolve(null),
    prisma.submission.count({
      where: {
        gradedAt: { not: null },
        unsubmittedAt: null,
        document: { is: buildClassAssignmentStudentDocumentCountWhere(active.id) },
      },
    }),
    prisma.document.count({
      where: buildClassAssignmentStudentDocumentCountWhere(active.id),
    }),
    getAvailableAssignmentTypesForScopes<{
      id: string;
      title: string;
      systemKey: string | null;
      kind: string | null;
      collaborationSupported: boolean;
    }>({
      scopes: [
        {
          organizationId: active.class.school.organizationId,
          schoolId: active.class.school.id,
          teacherProfileId: profile.id,
        },
      ],
      select: {
        id: true,
        title: true,
        systemKey: true,
        kind: true,
        collaborationSupported: true,
      },
      orderBy: { position: 'asc' },
    }),
  ]);

  // One query for the list, so the creation sheet knows which types can offer
  // the teacher's grammar-grading toggle.
  const gradesGrammarIds = await getGrammarGradingAssignmentTypeIds(
    assignmentTypes.map((assignmentType) => assignmentType.id)
  );
  const rubricMeta = await prisma.assignmentType.findMany({
    where: { id: { in: assignmentTypes.map((type) => type.id) } },
    select: {
      id: true,
      kind: true,
      rubric: { select: { name: true } },
    },
  });
  const rubricMetaById = new Map(rubricMeta.map((row) => [row.id, row]));
  const assignmentTypeOptions = assignmentTypes.map((assignmentType) => ({
    ...assignmentType,
    gradesGrammar: gradesGrammarIds.has(assignmentType.id),
    kind: rubricMetaById.get(assignmentType.id)?.kind ?? null,
    rubricName: rubricMetaById.get(assignmentType.id)?.rubric?.name ?? null,
  }));

  // An exit ticket is read for what the class understood, graded or not, so
  // its class read is built from every response rather than waiting on a
  // generated summary.
  const exitTicketConfig = parseStoredExitTicketConfig(
    active.assignment.exitTicketConfigJson
  );
  const exitTicketClassRead = isExitTicketAssignmentType(
    active.assignment.assignmentType
  )
    ? buildExitTicketClassRead({
        responses: await loadExitTicketResponses(active.id),
        config: exitTicketConfig,
      })
    : null;
  const insight =
    insightRow &&
    insightRow.status === 'ready' &&
    insightRow.summaryJson &&
    (
      await currentClassInsightRows([
        { ...insightRow, classAssignmentId: active.id },
      ])
    ).length > 0
      ? {
          status: 'ready' as const,
          submissionCount: insightRow.submissionCount,
          generatedAt: insightRow.generatedAt
            ? insightRow.generatedAt.toISOString()
            : null,
          summary: insightRow.summaryJson as unknown as ClassInsightSummary,
        }
      : null;

  const duplicateClassRows = await prisma.class.findMany({
    where: {
      teachers: { some: { id: profile.id } },
      isArchived: false,
      ...schoolYearWhere(schoolYearScope),
    },
    select: {
      id: true,
      grade: true,
      period: true,
      title: true,
    },
  });
  const duplicateClasses = duplicateClassRows
    .map((klass) => ({
      id: klass.id,
      name: formatClassLabel(klass),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    found: true as const,
    classInsightsEnabled,
    // The revised exit ticket builder ships with the Grading Assistant it was
    // written for, so an edit reopens a ticket in the form that made it.
    exitTicketRevisedBuilderEnabled:
      await isExitTicketGradingV2RolloutEnabled(),
    assignmentTypes: assignmentTypeOptions,
    activeClassId: active.classId,
    // Group setup is per class, because the roster is: one assignment pushed to
    // three sections needs three seating charts. `groupsOpened` decides whether
    // the button offers to set them up or to review what is already running.
    collaboration: active.assignment.collaborationEnabled
      ? {
          groupCount: active.documentGroups.length,
          groupsOpened: active.documentGroups.some(
            (group) => group.openedAt !== null
          ),
        }
      : null,
    classes: deployments.map((deployment) => ({
      id: deployment.classId,
      name: formatClassLabel(deployment.class),
    })),
    duplicateClasses,
    assignment: {
      id: active.assignment.id,
      classAssignmentId: active.id,
      postAt: active.postAt,
      dueAt: active.dueAt,
      title: active.assignment.title,
      prompt: active.assignment.prompt,
      promptAttachmentName: active.assignment.promptAttachmentName,
      submitForGrade: active.assignment.submitForGrade,
      pointValue: active.assignment.pointValue,
      rubricTotalPoints: active.assignment.rubricTotalPoints,
      gradingMode: active.assignment.gradingMode,
      tutorEnabled: active.assignment.tutorEnabled,
      celebrationSoundEnabled: active.assignment.celebrationSoundEnabled,
      collaborationGroupMode: active.assignment.collaborationGroupMode,
      collaborationGroupSize: active.assignment.collaborationGroupSize,
      gradingAssistantStrictnessLevel: active.assignment
        .gradingAssistantStrictnessLevel as GradingAssistantStrictnessLevel,
      assignmentTypeId: active.assignment.assignmentTypeId,
      assignmentTypeLocked: active.assignment.collaborationEnabled,
      // Null for everything that is not an exit ticket, and for an exit ticket
      // created before this column existed. The sheet falls back to the
      // default answers in both cases.
      exitTicket: exitTicketConfig,
      assignmentType: active.assignment.assignmentType,
      documentCount,
      gradedCount,
      insight,
      exitTicketClassRead,
      // Only where the planner is on; the step is not an index, so it can
      // never be read as a Class Summary next step.
      exitTicketPlanHref:
        exitTicketClassRead &&
        (await isLessonPlannerEnabled(profile.organization.id))
          ? `/app/lesson-planner?from=${active.id}&step=${EXIT_TICKET_SEED_STEP}`
          : null,
    },
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  if (profile.role !== 'TEACHER') {
    return dataResponse(
      { success: false, message: 'Only teachers can manage assignments.' },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const classId = url.searchParams.get('classId');
  if (!classId) {
    return dataResponse(
      { success: false, message: 'Class is required.' },
      { status: 400 }
    );
  }

  // Verify the teacher has access to this class
  const classAccess = await prisma.class.findFirst({
    where: { id: classId, teachers: { some: { id: profile.id } } },
    select: {
      id: true,
      school: { select: { id: true, organizationId: true } },
    },
  });
  if (!classAccess) {
    return dataResponse(
      { success: false, message: 'Class not found.' },
      { status: 404 }
    );
  }

  const formData = await request.formData();
  const intent = formData.get('intent')?.toString();

  if (assignmentPromptAttachmentRequestTooLarge(request)) {
    return dataResponse(
      { success: false, message: 'PDF is too large. Maximum size is 10 MB.' },
      { status: 413 }
    );
  }

  if (intent === 'create-assignment' || intent === 'update-assignment') {
    const assignmentIdParam = params.assignmentId;
    const assignmentId =
      formData.get('assignmentId')?.toString() ?? assignmentIdParam ?? '';
    const assignmentTypeId = formData.get('assignmentTypeId')?.toString();
    const titleRaw = formData.get('title')?.toString() ?? '';
    const promptRaw = formData.get('prompt')?.toString() ?? '';
    const strictnessRaw = formData.get('gradingAssistantStrictnessLevel');
    const postAtRaw = formData.get('postAt')?.toString()?.trim() ?? '';
    const dueAtRaw = formData.get('dueAt')?.toString()?.trim() ?? '';

    const prompt = promptRaw.trim();
    const { parseRequiredAssignmentTitle } = await import(
      '~/utils/assignment-title-validation'
    );
    const parsedTitle = parseRequiredAssignmentTitle(titleRaw);
    if (!parsedTitle.ok) {
      return dataResponse(
        { success: false, message: parsedTitle.message },
        { status: 400 }
      );
    }
    const title = parsedTitle.title;
    const gradingAssistantStrictnessLevel =
      intent === 'create-assignment'
        ? strictnessRaw
          ? parseGradingAssistantStrictnessLevel(strictnessRaw)
          : DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL
        : null;

    if (!assignmentTypeId) {
      return dataResponse(
        { success: false, message: 'Assignment type is required.' },
        { status: 400 }
      );
    }

    // Scope assignment type availability to this teacher+class
    const allowedAssignmentTypes = await getAvailableAssignmentTypesForScopes<{
      id: string;
      systemKey: string | null;
      kind: string | null;
    }>({
      scopes: [
        {
          organizationId: classAccess.school.organizationId,
          schoolId: classAccess.school.id,
          teacherProfileId: profile.id,
        },
      ],
      select: { id: true, systemKey: true, kind: true },
    });
    const selectedAssignmentType = allowedAssignmentTypes.find(
      (type) => type.id === assignmentTypeId
    );
    if (selectedAssignmentType?.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY) {
      return dataResponse(
        {
          success: false,
          message: 'Choose an APUSH prompt from the library first.',
        },
        { status: 400 }
      );
    }

    // An exit ticket's prompt is composed from the form answers, here as well
    // as on the create API, so editing one cannot replace a composed prompt
    // with whatever the browser happened to post.
    const resolvedPrompt = resolveAssignmentPrompt({
      assignmentTypeKind: selectedAssignmentType?.kind,
      postedPrompt: prompt,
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
    if (intent === 'create-assignment' && !gradingAssistantStrictnessLevel) {
      return dataResponse(
        {
          success: false,
          message: 'Grading assistant strictness level is invalid.',
        },
        { status: 400 }
      );
    }

    const gradingIntent = parseAssignmentGradingIntent(formData, {
      kind: selectedAssignmentType?.kind ?? null,
    });
    if (!gradingIntent.success) {
      return dataResponse(
        { success: false, message: gradingIntent.message },
        { status: 400 }
      );
    }
    const rubricOverrides = parseAssignmentRubricOverrides(formData);
    if (!rubricOverrides.success) {
      return dataResponse(
        { success: false, message: rubricOverrides.message },
        { status: 400 }
      );
    }

    if (gradingIntent.data.submitForGrade) {
      const pointValue = gradingIntent.data.pointValue;
      if (pointValue != null) {
        const assignmentTypeForPoints = await prisma.assignmentType.findFirst({
          where: { id: assignmentTypeId },
          select: {
            kind: true,
            rubric: { select: { name: true } },
          },
        });
        const engagementError = dailyPagesEngagementPointValueError({
          kind: assignmentTypeForPoints?.kind ?? null,
          rubricName: assignmentTypeForPoints?.rubric?.name ?? null,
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

    // Daily Pages writing time and paragraph type were removed: anything sent
    // for either is ignored, never rejected, and a stored value is left alone.

    const promptAttachment = formData.get('promptAttachment');
    let promptAttachmentData:
      | {
          promptAttachmentKey: string | null;
          promptAttachmentName: string | null;
          promptAttachmentSize: number | null;
        }
      | undefined =
      formData.get('removePromptAttachment') === 'true'
        ? {
            promptAttachmentKey: null,
            promptAttachmentName: null,
            promptAttachmentSize: null,
          }
        : undefined;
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

    const tutorEnabledResult = parseAssignmentTutorEnabled(formData);
    if (!tutorEnabledResult.success) {
      return dataResponse(
        { success: false, message: tutorEnabledResult.message },
        { status: 400 }
      );
    }

    // Parse optional deployment dates (per-class)
    let postAt: Date | null | undefined = undefined;
    let dueAt: Date | null | undefined = undefined;
    if (postAtRaw) {
      const parsed = new Date(postAtRaw);
      if (Number.isNaN(parsed.getTime())) {
        return dataResponse(
          { success: false, message: 'The post date is invalid.' },
          { status: 400 }
        );
      }
      postAt = parsed;
    } else if (formData.has('postAt')) {
      postAt = null;
    }
    if (dueAtRaw) {
      const parsed = new Date(dueAtRaw);
      if (Number.isNaN(parsed.getTime())) {
        return dataResponse(
          { success: false, message: 'The due date is invalid.' },
          { status: 400 }
        );
      }
      dueAt = parsed;
    } else if (formData.has('dueAt')) {
      dueAt = null;
    }

    if (intent === 'create-assignment') {
      try {
        await createAssignmentDeployedToClasses({
          data: {
            assignmentTypeId,
            title,
            prompt: assignmentPrompt,
            ...(exitTicketConfigJson ? { exitTicketConfigJson } : {}),
            submitForGrade: gradingIntent.data.submitForGrade,
            pointValue: gradingIntent.data.pointValue,
            rubricTotalPoints: rubricOverrides.data.rubricTotalPoints,
            gradingMode: exitTicketGradingModeFor({
              assignmentTypeKind: selectedAssignmentType?.kind,
              formData,
              gradingMode: rubricOverrides.data.gradingMode,
            }),
            gradingAssistantStrictnessLevel: gradingAssistantStrictnessLevel!,
            tutorEnabled: tutorEnabledResult.value,
            ...celebrationSoundData(formData),
            ...promptAttachmentData,
          },
          classIds: [classId],
          deployment: {
            postAt: postAt ?? null,
            dueAt: dueAt ?? null,
          },
        });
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
        throw error;
      }

      return dataResponse({
        success: true,
        message: 'Assignment created successfully.',
      });
    }

    // Update path
    // Load current to validate and to cleanup attachments if needed
    const existingAssignment = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        classAssignments: { some: { classId } },
      },
      select: {
        id: true,
        assignmentTypeId: true,
        collaborationEnabled: true,
        promptAttachmentKey: true,
        assignmentType: { select: { systemKey: true } },
      },
    });
    if (!existingAssignment) {
      return dataResponse(
        { success: false, message: 'Assignment not found.' },
        { status: 404 }
      );
    }

    if (
      assignmentTypeId !== existingAssignment.assignmentTypeId &&
      existingAssignment.collaborationEnabled
    ) {
      return dataResponse(
        {
          success: false,
          message:
            'Assignment type cannot change on a collaborative assignment.',
        },
        { status: 409 }
      );
    }

    if (assignmentTypeId !== existingAssignment.assignmentTypeId) {
      const sharedArtifact = await prisma.documentGroup.findFirst({
        where: {
          documentId: { not: null },
          classAssignment: { assignmentId: existingAssignment.id },
        },
        select: { id: true },
      });
      if (sharedArtifact) {
        return dataResponse(
          {
            success: false,
            message:
              'Assignment type cannot change after shared group drafts are created.',
          },
          { status: 409 }
        );
      }
    }

    try {
      await updateAssignmentInClassDeployment({
        assignmentId: existingAssignment.id,
        classId,
        data: {
          assignmentTypeId,
          title,
          prompt: assignmentPrompt,
          // Cleared rather than left alone: a type changed away from Exit
          // Ticket must not keep a config describing a prompt it no longer
          // has. Prisma.DbNull is how a nullable Json column is set to null.
          exitTicketConfigJson: exitTicketConfigJson ?? Prisma.DbNull,
          submitForGrade: gradingIntent.data.submitForGrade,
          pointValue: gradingIntent.data.pointValue,
          ...(formData.has('rubricTotalPoints')
            ? { rubricTotalPoints: rubricOverrides.data.rubricTotalPoints }
            : {}),
          ...(formData.has('gradingMode')
            ? {
                gradingMode: exitTicketGradingModeFor({
                  assignmentTypeKind: selectedAssignmentType?.kind,
                  formData,
                  gradingMode: rubricOverrides.data.gradingMode,
                }),
              }
            : {}),
          ...(gradingAssistantStrictnessLevel
            ? { gradingAssistantStrictnessLevel }
            : {}),
          ...(formData.has('tutorEnabled')
            ? { tutorEnabled: tutorEnabledResult.value }
            : {}),
          ...celebrationSoundData(formData),
          ...promptAttachmentData,
        },
      });
      if (postAt !== undefined || dueAt !== undefined) {
        await prisma.classAssignment.updateMany({
          where: { assignmentId: existingAssignment.id, classId },
          data: {
            ...(postAt !== undefined ? { postAt } : {}),
            ...(dueAt !== undefined ? { dueAt } : {}),
          },
        });
      }
    } catch (error) {
      if (
        promptAttachmentData?.promptAttachmentKey &&
        promptAttachmentData.promptAttachmentKey !==
          existingAssignment.promptAttachmentKey
      ) {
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
      throw error;
    }
    if (
      promptAttachmentData &&
      existingAssignment.promptAttachmentKey &&
      existingAssignment.promptAttachmentKey !==
        promptAttachmentData.promptAttachmentKey
    ) {
      await deleteAssignmentPromptAttachment(
        existingAssignment.promptAttachmentKey
      ).catch(() => {});
    }

    // The editor sends the full list of classes the teacher picked. Older
    // clients (and the exit ticket sheet) never send it, and keep their
    // classes as they are.
    if (formData.get('classChange') === 'true') {
      const requestedClassIds = formData
        .getAll('classIds')
        .map((value) => value.toString());
      try {
        const plan = await changeAssignmentClasses({
          assignmentId: existingAssignment.id,
          teacherMembershipId: profile.id,
          requestedClassIds,
          deployment: { postAt: postAt ?? null, dueAt: dueAt ?? null },
        });
        return dataResponse({
          success: true,
          message: 'Assignment updated successfully.',
          classIds: plan.classIds,
          activeClassId: plan.classIds.includes(classId)
            ? classId
            : (plan.classIds[0] ?? classId),
        });
      } catch (error) {
        if (error instanceof AssignmentClassChangeError) {
          return dataResponse(
            {
              success: false,
              message: `Your other changes were saved. ${error.message}`,
            },
            { status: error.status }
          );
        }
        throw error;
      }
    }

    return dataResponse({
      success: true,
      message: 'Assignment updated successfully.',
    });
  }

  return dataResponse(
    { success: false, message: 'Unsupported action.' },
    { status: 400 }
  );
}

export default function AssignmentDetailRoute() {
  const data = useLoaderData<typeof loader>();
  const freeUsage = useFreeAccountUsage();
  const navigate = useNavigate();
  const navigateToNewAssignmentPage = useNavigateToNewAssignmentPage();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);
  const ignoreEditSheetCloseUntilRef = useRef(0);

  const handleEditSheetOpenChange = (open: boolean) => {
    if (
      !open &&
      typeof performance !== 'undefined' &&
      performance.now() < ignoreEditSheetCloseUntilRef.current
    ) {
      return;
    }
    setIsEditSheetOpen(open);
  };

  const openExitTicketEditSheet = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(DEV_PANEL_DISMISS_EVENT));
    }
    prepareAppShellForRadixSheet();
    if (typeof performance !== 'undefined') {
      ignoreEditSheetCloseUntilRef.current = performance.now() + 750;
    }
    setIsEditSheetOpen(true);
  };

  useEffect(() => {
    if (!data.found) return;
    prepareAppShellForRadixSheet();
  }, [data.found, data.found ? data.assignment.id : null, data.found ? data.activeClassId : null]);

  if (!data.found) {
    return (
      <PageShell>
        <div className="text-foreground" data-testid="assignment-detail-page">
          <div className="mb-4">
            <Button asChild variant="ghost" size="sm">
              <Link to="/app/assignments" className="w-fit">
                <CaretLeftIcon className="mr-1 h-4 w-4" /> Back to assignments
              </Link>
            </Button>
          </div>

          <div className="rounded-xl bg-card p-6 text-center ring-1 ring-border">
            <p className="text-sm text-muted-foreground">
              Assignment not found.
            </p>
          </div>
        </div>
      </PageShell>
    );
  }

  const { assignment, activeClassId, classes, collaboration } = data;
  const backHref = `/app/my-classes/${activeClassId}?tab=assignments`;

  /**
   * Back goes back — to whatever opened this page (a class's Assignments tab,
   * the cross-class My Assignments list), not to a hardcoded destination.
   * In-page navigation here replaces history rather than pushing, so one press
   * always leaves the page instead of unwinding class switches first. The
   * href fallback covers a cold deep link, which has nothing to go back to.
   */
  const canGoBack =
    typeof window !== 'undefined' &&
    typeof window.history.state?.idx === 'number' &&
    window.history.state.idx > 0;

  const handleBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!canGoBack) return;
    event.preventDefault();
    navigate(-1);
  };
  const canEdit =
    assignment.assignmentType.systemKey !== AP_HISTORY_ASSIGNMENT_TYPE_KEY;

  const assignmentForContent: AssignmentSummarySheetAssignment = {
    id: assignment.id,
    classAssignmentId: assignment.classAssignmentId,
    title: assignment.title,
    prompt: assignment.prompt,
    promptAttachmentName: assignment.promptAttachmentName,
    submitForGrade: assignment.submitForGrade,
    pointValue: assignment.pointValue,
    assignmentType: assignment.assignmentType,
    documentCount: assignment.documentCount,
    gradedCount: assignment.gradedCount,
    insight: assignment.insight,
  };

  const handleViewDocuments = () => {
    const next = new URLSearchParams();
    next.set('tab', 'documents');
    next.set('assignmentId', assignment.id);
    mergeClassDocumentsViewPreferences(next);
    navigate(`/app/my-classes/${activeClassId}?${next.toString()}`);
  };

  const handleClassChange = (classId: string) => {
    setIsEditSheetOpen(false);
    const next = new URLSearchParams(searchParams);
    next.set('classId', classId);
    setSearchParams(next, { replace: true });
  };

  const documentCount = assignment.documentCount;
  const activeClassOption = classes.find(
    (klass) => klass.id === activeClassId
  ) ?? { id: activeClassId, name: 'This class' };

  return (
    <PageShell>
      <div className="text-foreground" data-testid="assignment-detail-page">
        <div className="mb-4">
          <Button asChild variant="ghost" size="sm">
            <Link to={backHref} onClick={handleBack} className="w-fit">
              <CaretLeftIcon className="mr-1 h-4 w-4" /> Back to assignments
            </Link>
          </Button>
        </div>

        <>
          <div
            className="mb-6 overflow-hidden rounded-xl border bg-white dark:bg-card"
            data-tour="assignment-header"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-balance text-xl font-semibold tracking-tight sm:text-2xl">
                    {assignment.title?.trim() || 'Untitled Assignment'}
                  </h1>
                  <AssignmentTryItPill
                    assignment={{
                      id: assignment.id,
                      assignmentTypeId: assignment.assignmentType?.id,
                      classId: activeClassId,
                    }}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-base/6 text-muted-foreground sm:text-sm/5">
                  {assignment.assignmentType ? (
                    <Badge variant="outline" size="sm">
                      {assignment.assignmentType.title}
                    </Badge>
                  ) : null}
                  <TutorOffBadge tutorEnabled={assignment.tutorEnabled} />
                  <span>
                    {assignment.submitForGrade
                      ? `${assignment.pointValue ?? 100} points`
                      : 'View only'}
                  </span>
                  <span>
                    {documentCount}{' '}
                    {documentCount === 1 ? 'document' : 'documents'}
                  </span>
                </div>
              </div>
              <AssignmentDetailHeaderActions
                assignmentId={assignment.id}
                canEdit={canEdit}
                collaboration={collaboration ?? undefined}
                classAssignmentId={assignment.classAssignmentId}
                onDuplicate={() => {
                  navigateToNewAssignmentPage({
                    assignmentTypeId: assignment.assignmentTypeId,
                    classId: activeClassId,
                    title: `Copy of ${assignment.title?.trim() || 'Untitled Assignment'}`,
                    prompt: assignment.prompt,
                  });
                }}
                onEdit={() => {
                  if (isExitTicketAssignmentType(assignment.assignmentType)) {
                    openExitTicketEditSheet();
                    return;
                  }
                  void navigate(
                    `/app/assignments/${assignment.id}/edit?classId=${activeClassId}`
                  );
                }}
                collaborationEnabled={Boolean(collaboration)}
                groupsNotOpened={Boolean(
                  collaboration && !collaboration.groupsOpened
                )}
                duplicateDisabled={Boolean(
                  !freeUsage?.monthly &&
                    freeUsage?.assignments.find(
                      (row) =>
                        row.kind === assignment.assignmentType.kind &&
                        !row.unlimited
                    )?.remaining === 0
                )}
                duplicateDisabledNote={
                  !freeUsage?.monthly &&
                  freeUsage?.assignments.find(
                    (row) =>
                      row.kind === assignment.assignmentType.kind &&
                      !row.unlimited
                  )?.remaining === 0 ? (
                    <span className="text-xs text-amber-800">
                      No {assignment.assignmentType.title} left
                    </span>
                  ) : null
                }
                classPicker={
                  classes.length > 1 ? (
                    <Select
                      value={activeClassId}
                      onValueChange={handleClassChange}
                    >
                      <SelectTrigger
                        className="w-[200px]"
                        aria-label="Class"
                        data-testid="assignment-detail-class-picker"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((klass) => (
                          <SelectItem key={klass.id} value={klass.id}>
                            {klass.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : classes.length === 1 ? (
                    <span
                      className="hidden text-sm text-muted-foreground md:inline"
                      data-testid="assignment-detail-class-picker"
                    >
                      {activeClassOption.name}
                    </span>
                  ) : null
                }
              />
            </div>
          </div>

          {data.assignment.exitTicketClassRead ? (
            <div className="mb-4">
              <ExitTicketClassReadPanel
                read={data.assignment.exitTicketClassRead}
                planHref={data.assignment.exitTicketPlanHref}
              />
            </div>
          ) : null}
          <AssignmentSummarySheetContent
            assignment={assignmentForContent}
            classInsightsEnabled={data.classInsightsEnabled}
            onViewDocuments={handleViewDocuments}
            renderSheet={false}
            hideHeader
          />
        </>

        {/* Editing uses the same sheet as creating — one form, one layout,
            with the settings that cannot change after creation frozen. */}
        <AssignmentCreationSheet
          open={isEditSheetOpen}
          onOpenChange={handleEditSheetOpenChange}
          entryPoint="class"
          fixedClassId={activeClassId}
          assignmentTypes={data.assignmentTypes}
          teacherClasses={[activeClassOption]}
          editingAssignment={{
            id: assignment.id,
            promptAttachmentName: assignment.promptAttachmentName,
            assignmentTypeLocked: assignment.assignmentTypeLocked,
          }}
          initialAssignmentTypeId={assignment.assignmentTypeId}
          initialTitle={assignment.title ?? ''}
          initialPrompt={assignment.prompt}
          initialPostAt={assignment.postAt ?? null}
          initialDueAt={assignment.dueAt ?? null}
          initialSubmitForGrade={assignment.submitForGrade}
          initialPointValue={assignment.pointValue}
          initialRubricTotalPoints={assignment.rubricTotalPoints}
          initialGradingMode={
            assignment.gradingMode === 'bands' ? 'bands' : 'step'
          }
          initialTutorEnabled={assignment.tutorEnabled}
          initialCelebrationSoundEnabled={assignment.celebrationSoundEnabled}
          initialCollaborationEnabled={Boolean(data.collaboration)}
          initialCollaborationGroupMode={toCollaborationGroupMode(
            assignment.collaborationGroupMode
          )}
          initialCollaborationGroupSize={assignment.collaborationGroupSize}
          initialGradingAssistantStrictnessLevel={
            assignment.gradingAssistantStrictnessLevel
          }
          initialExitTicketMode={assignment.exitTicket?.mode}
          initialExitTicketFocus={
            assignment.exitTicket?.mode === 'specific'
              ? assignment.exitTicket.focus
              : undefined
          }
          initialExitTicketTopic={
            assignment.exitTicket?.mode === 'specific'
              ? assignment.exitTicket.topic
              : undefined
          }
          initialExitTicketAnswerType={
            assignment.exitTicket?.mode === 'specific'
              ? assignment.exitTicket.answerType
              : undefined
          }
          initialExitTicketLessonNotes={
            assignment.exitTicket?.lessonNotes ?? null
          }
          initialExitTicketReflectionPrompt={
            assignment.exitTicket?.mode === 'basic'
              ? (assignment.exitTicket.reflectionPrompt ?? null)
              : null
          }
          initialExitTicketGrading={assignment.exitTicket?.grading ?? null}
          initialExitTicketConfig={assignment.exitTicket ?? null}
          exitTicketRevisedBuilderEnabled={data.exitTicketRevisedBuilderEnabled}
        />

      </div>
    </PageShell>
  );
}
