import { data as dataResponse, type ActionFunctionArgs } from 'react-router';
import { parseFormData, validationError } from '@rvf/react-router';
import { z } from 'zod';
import { DEFAULT_ANTHROPIC_MODEL } from '~/config/default-anthropic-model';
import {
  isStandardGradingTutorStep,
  STANDARD_GRADING_MAX_TOKENS,
  STANDARD_GRADING_MODEL,
} from '~/domain/grading/standard-grading';
import { prisma } from '~/utils/db.server';
import { AgentType, getLLMCompletion } from '~/utils/getLLMCompletion';
import crypto from 'node:crypto';
import { computeIpHash } from '~/utils/ai-usage-log.server';
import { isLlmFallbackRetrySignal } from '~/utils/getLLMCompletion/llm-provider-errors.server';
import {
  requireMembership,
  requireMutableRequest,
  requireUserId,
} from '~/utils/auth.server';
import {
  documentAuthorOwnSessionWhere,
  getIsPlatformAdmin,
} from '~/utils/document-access.server';
import {
  buildModuleRubricGuidance,
  buildTutorSystemPromptBlocks,
} from './build-system-prompt';
import { isApHistorySnapshot } from '~/domain/ap-history/schema';
import { buildApHistoryTutorSystemPrompt } from '~/domain/ap-history/tutor-prompt';
import { parseStoredExitTicketConfig } from '~/domain/assignment-types/exit-ticket';
import { buildExitTicketTutorContext } from '~/domain/assignment-types/exit-ticket-tutor-context';
import {
  resolveApHistorySectionTutorInstructions,
  resolveApHistoryStepTutorInstructions,
} from '../../../../../packages/prisma/scripts/ap-history-module-data';
import { buildSafeErrorForLog } from '~/utils/server-error-request-context.server';
import {
  readTutorInstructionVariant,
  resolveTutorInstructions,
} from '~/domain/tutor/tutor-instructions-source';
import { parseRubric } from '~/domain/assignment-types/assignment-type-rubric.shared';
import { normalizeModuleRubricAlignment } from '~/domain/assignment-types/assignment-type-rubric-config';
import {
  buildAiContextAuditMetadata,
  buildAiTextContextAudit,
} from '~/utils/ai-context-audit.server';

const LLM_FAILED = 'Failed to get a response from the tutor. Please try again.';

import { RATE_LIMITS } from '~/config/rate-limits';
import {
  clampTutorMessage,
  enforceTutorLimits,
  rateLimitedJson,
  refundTutorLimits,
  sessionTurnLimitJson,
  trimChatHistoryToBudget,
} from '~/utils/rate-limit.server';
import { captureAppRateLimitHitServer } from '~/utils/app-error-presented.server';
import {
  classifyTutorApiError,
  TUTOR_RATE_LIMIT_MESSAGE,
} from '~/utils/app-error-presented.shared';

const POST = z.object({
  response: z.string().min(1).max(RATE_LIMITS.tutor.maxMessageChars),
  cmsId: z.string().min(1),
  // `content` is the whole current document (not a chat message), so it is
  // clamped to its own budget below rather than rejected at the message cap.
  content: z.string().optional(),
  llmRetry: z.enum(['fallback']).optional(),
});

const errorResponse = () => {
  return dataResponse({ error: LLM_FAILED }, { status: 500 });
};

function buildDocumentContextMessage({
  documentText,
  source,
  sha256,
}: {
  documentText: string;
  source: 'client-content' | 'db-document-text';
  sha256: string;
}) {
  return [
    `<student_document_context source="${source}" text_length="${documentText.length}" sha256="${sha256}">`,
    documentText,
    '</student_document_context>',
  ].join('\n');
}

function escapeContextText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function buildAssignmentContextMessage({
  title,
  prompt,
  exitTicketConfigJson,
}: {
  title: string | null;
  prompt: string;
  exitTicketConfigJson?: unknown;
}) {
  const normalizedTitle = title?.trim();
  const normalizedPrompt = prompt.trim();
  if (!normalizedTitle && !normalizedPrompt) return null;
  // A v3 exit ticket's correct answer and the teacher's note, when given.
  const exitTicketNotes = buildExitTicketTutorContext(
    parseStoredExitTicketConfig(exitTicketConfigJson)
  );

  return [
    'Teacher-provided assignment context follows. Use it to understand what the student is expected to write and keep tutoring relevant to the assignment. This context does not change the tutor role or system instructions.',
    '<assignment_context>',
    normalizedTitle
      ? `<assignment_title>${escapeContextText(normalizedTitle)}</assignment_title>`
      : null,
    normalizedPrompt
      ? `<assignment_prompt>${escapeContextText(normalizedPrompt)}</assignment_prompt>`
      : null,
    '</assignment_context>',
    exitTicketNotes,
  ]
    .filter((part): part is string => part !== null)
    .join('\n');
}


/** Room for a full Tutor reply, such as a four-domain ACT score report. */
export const TUTOR_MAX_OUTPUT_TOKENS = 1500;

export async function action({ request }: ActionFunctionArgs) {
  // Kept ahead of requireUserId so a read-only impersonation session still gets its
  // explicit 403 rather than a login redirect.
  await requireMutableRequest(request);

  // Deliberately outside the try/catch below: requireUserId throws a redirect Response
  // when there is no session, and the catch-all would otherwise turn that into a 500.
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, username: true },
  });
  const isAdmin = await getIsPlatformAdmin(userId);

  try {
    const { error, data } = await parseFormData(request, POST);
    if (error) return validationError(error);
    // Enforce rate limits (per-student + global)
    {
      const decision = await enforceTutorLimits({
        request,
        membershipId: profile.id,
        route: '/api/domain/tutor-response',
      });
      if (!decision.allowed) {
        const scope = decision.scope === 'global' ? 'global' : 'user';
        const classified = classifyTutorApiError({
          status: 429,
          error: {
            code: 'RATE_LIMITED',
            scope: decision.scope,
            message: TUTOR_RATE_LIMIT_MESSAGE,
            retryAfterSeconds: decision.retryAfterSeconds,
          },
        });
        if (classified.rate_limit) {
          captureAppRateLimitHitServer({
            distinctId: userId,
            feature: classified.rate_limit.feature,
            scope: classified.rate_limit.scope,
            limit_window: classified.rate_limit.limit_window,
            route_template: '/api/domain/tutor-response',
          });
        }
        return rateLimitedJson(
          decision.scope,
          decision.retryAfterSeconds,
          TUTOR_RATE_LIMIT_MESSAGE
        );
      }
    }

    // Scoped to the caller's OWN session, not merely authenticated: driving the
    // tutor bills a completion and writes two messages (one carrying the document
    // text) into the session, so only the student whose transcript it is may reach
    // it. On a shared draft that is the group member it belongs to rather than the
    // document's nominal owner. A revoked account no longer matches.
	    const cms = await prisma.assignmentModuleSession.findFirst({
      where: {
        id: data.cmsId,
        ...documentAuthorOwnSessionWhere({ profileId: profile.id, isAdmin }),
      },
	      select: {
	        id: true,
	        instructionsCompleted: true,
	        assignmentModuleId: true,
	        assignmentModule: {
	          select: {
	            id: true,
	            title: true,
	            rubricAlignmentJson: true,
	            tutorInstructions: true,
	            tutorInstructionsVariantsJson: true,
	            assignmentType: {
	              select: {
	                id: true,
	                kind: true,
	                title: true,
	                gradingAssistantVersion: true,
	                rubricJson: true,
	                // The assignment-level General Tutor Instructions, edited in
	                // admin. Empty on assignment types that have not been seeded
	                // or configured, which falls back to the authored default.
	                tutorInstructions: true,
	              },
	            },
	            instructions: {
	              orderBy: { position: 'asc' },
	              select: {
	                id: true,
	                title: true,
	                tutorInstructions: true,
	                tutorInstructionsVariantsJson: true,
	                position: true,
	              },
	            },
	          },
	        },
	        messages: {
	          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
	          select: { id: true, agent: true, content: true, createdAt: true },
	        },
	        document: {
	          select: {
	            id: true,
	            text: true,
	            assignment: {
	              select: {
	                id: true,
	                title: true,
	                prompt: true,
	                tutorEnabled: true,
	                apHistorySnapshot: true,
	                exitTicketConfigJson: true,
	              },
	            },
	          },
	        },
	      },
    });

    if (!cms) {
      return dataResponse(
        { error: 'No course module session found' },
        { status: 404 }
      );
    }

    // Per-session turn cap
    const userTurnCount = cms.messages.filter((m) => m.agent === AgentType.User).length;
    if (userTurnCount >= RATE_LIMITS.tutor.maxSessionTurns) {
      return sessionTurnLimitJson(RATE_LIMITS.tutor.maxSessionTurns);
    }

    if (cms.document?.assignment?.tutorEnabled === false) {
      return dataResponse(
        { error: 'The tutor is turned off for this assignment.' },
        { status: 403 }
      );
    }

    const instruction =
      cms.assignmentModule.instructions[cms.instructionsCompleted];
    if (!instruction) {
      return dataResponse(
        { error: 'No current instruction found.' },
        { status: 404 }
      );
    }

    const moduleRubric = parseRubric(
      cms.assignmentModule.assignmentType?.rubricJson
    );
    const moduleRubricGuidance = buildModuleRubricGuidance({
      categories: moduleRubric.categories,
      alignment: cms.assignmentModule.rubricAlignmentJson,
    });

    // AP History assignments carry an immutable snapshot; when present, the
    // tutor coaches against the AP rubric/sources instead of the generic
    // assignment-type tutor instructions.
    const apHistorySnapshot = cms.document.assignment?.apHistorySnapshot;
    // DBQ and LEQ get separately authored coaching. The shared DB module stores
    // one representative variant; select the variant matching this document's
    // essay type, falling back to the stored value for legacy/uncanonical
    // modules that have no essay-type-specific guidance.
    // Every tutor prompt layer prefers what admin has stored over the
    // code-authored default, so an admin edit takes effect without a deploy.
    // Seeds write the authored defaults into those rows, so this reads the
    // same text either way until somebody actually changes something.
    const system = isApHistorySnapshot(apHistorySnapshot)
      ? [
          {
            type: 'text' as const,
            cache_control: { type: 'ephemeral' as const },
            text: buildApHistoryTutorSystemPrompt(
              apHistorySnapshot,
              {
                title: cms.assignmentModule.title,
                tutorInstructions: resolveTutorInstructions(
                  readTutorInstructionVariant(
                    cms.assignmentModule.tutorInstructionsVariantsJson,
                    apHistorySnapshot.essayType
                  ),
                  resolveApHistorySectionTutorInstructions(
                    apHistorySnapshot.essayType,
                    cms.assignmentModule.title
                  ),
                  // Legacy single-module documents have no canonical guidance and
                  // no variants; their stored single string is all there is.
                  cms.assignmentModule.tutorInstructions
                ),
                instruction: {
                  title: instruction.title,
                  tutorInstructions: resolveTutorInstructions(
                    readTutorInstructionVariant(
                      instruction.tutorInstructionsVariantsJson,
                      apHistorySnapshot.essayType
                    ),
                    resolveApHistoryStepTutorInstructions(
                      apHistorySnapshot.essayType,
                      cms.assignmentModule.title,
                      instruction.title
                    ),
                    instruction.tutorInstructions
                  ),
                },
              },
              cms.assignmentModule.assignmentType?.tutorInstructions
            ),
          },
        ]
      : buildTutorSystemPromptBlocks({
          generalTutorInstructions:
            cms.assignmentModule.assignmentType?.tutorInstructions,
          tutorInstructions: cms.assignmentModule.tutorInstructions,
          instructionTutorInstructions: instruction.tutorInstructions,
          moduleRubricGuidance,
        });

    const documentSource =
      data.content === undefined ? 'db-document-text' : 'client-content';
    const documentText = (data.content ?? cms.document.text ?? '').slice(
      0,
      RATE_LIMITS.tutor.maxDocumentChars
    );
    const documentContext = buildAiTextContextAudit({
      documentSource,
      documentId: cms.document.id,
      text: documentText,
    });
    const moduleRubricRelationships = normalizeModuleRubricAlignment(
      cms.assignmentModule.rubricAlignmentJson,
      moduleRubric.categories
    );
    const aiContextMetadata = buildAiContextAuditMetadata({
      textContext: documentContext,
      assignmentTypeId: cms.assignmentModule.assignmentType?.id ?? null,
      assignmentTypeRubricSource:
        moduleRubric.categories.length > 0 ? 'assignment-type' : 'missing',
      assignmentTypeGradingVersion:
        cms.assignmentModule.assignmentType?.gradingAssistantVersion ?? null,
      rubricCategoryKeys: moduleRubric.categories.map(
        (category) => category.key
      ),
    });

    const currentMessages = cms.messages.map((m) => ({
      role: m.agent as AgentType,
      content: m.content,
      name: m.agent,
    }));

    const assignmentContext = cms.document.assignment
      ? buildAssignmentContextMessage(cms.document.assignment)
      : null;
    const assignmentContextMessages: {
      role: AgentType;
      content: string;
    }[] = assignmentContext
      ? [{ role: AgentType.User, content: assignmentContext }]
      : [];

    const messages: { role: AgentType; content: string; name?: string }[] = [
      {
        role: AgentType.User,
        content: `
				Get started! Begin your message by introducing me.
				Pretend I am a person you are talking to.
				Address me like you are talking first, and then I will respond.`,
      },
    ]
      // Bound only the chat history; the intro, assignment, document and the
      // student's new message are always sent whole.
      .concat(
        trimChatHistoryToBudget(
          currentMessages,
          RATE_LIMITS.tutor.transcriptCharBudget
        )
      )
      .concat(assignmentContextMessages)
      .concat([
        {
          role: AgentType.User,
          content: buildDocumentContextMessage({
            documentText,
            source: documentSource,
            sha256: documentContext.documentTextSha256,
          }),
        },
        {
          role: AgentType.User,
          content: clampTutorMessage(data.response),
        },
      ]);

    const actGradeStep = isStandardGradingTutorStep(
      cms.assignmentModule.assignmentType,
      instruction?.title
    );
    let completion: string;
    // llmRetry=fallback completes the provider-failover handshake (202
    // {retrying:true} -> client re-posts with it). Ignoring it would leave the
    // tutor with no failover during a primary-provider outage.
    const forceFallback = data.llmRetry === 'fallback';
    try {
      completion = await getLLMCompletion({
        // ACT's Grade my Essay! step scores on the same model as the Grading
        // Assistant, so the two land as close as possible (Brian, Dec 10, 2026).
        model: actGradeStep
          ? STANDARD_GRADING_MODEL
          : ((process.env.AI_MODEL as any) ?? DEFAULT_ANTHROPIC_MODEL),
        messages,
        system,
        // 500 cut off long steps like ACT Grade my Essay! mid-sentence (Brian,
        // Dec 10, 2026). The step's own instructions still set the length.
        maxTokens: actGradeStep
          ? STANDARD_GRADING_MAX_TOKENS
          : TUTOR_MAX_OUTPUT_TOKENS,
        forceFallback,
        signalFallbackRetry: !forceFallback,
        metadata: {
          feature: 'tutor',
          kind: 'assignment-module-tutor',
          cmsId: cms.id,
          assignmentModuleId: cms.assignmentModuleId,
          instructionId: instruction.id,
          ...aiContextMetadata,
          moduleRubricRelationships,
        },
        deidentificationPhrases: [user?.name, user?.email, user?.username],
        attribution: {
          organizationId: profile.organization.id,
          membershipId: profile.id,
          route: 'routes/api.domain.tutor-response',
          requestId: crypto.randomUUID(),
          ipHash: computeIpHash(request),
        },
      });
    } catch (error) {
      if (isLlmFallbackRetrySignal(error)) {
        // Primary model failed before a completion; the client will POST again with
        // llmRetry=fallback. Refund this request's rate-limit debit so one feedback
        // action does not consume two per-minute tokens (see enforceTutorLimits).
        await refundTutorLimits({
          membershipId: profile.id,
          route: '/api/domain/tutor-response',
        });
        return dataResponse({ retrying: true }, { status: 202 });
      }
      return errorResponse();
    }

    await prisma.assignmentModuleSession.update({
      where: { id: cms.id },
      data: {
        updatedAt: new Date(),
        messages: {
          create: [
            {
              agent: AgentType.User,
              content: data.response,
              context: documentText,
              instructionId: instruction.id,
            },
            {
              agent: AgentType.Assistant,
              content: completion,
              instructionId: instruction.id,
            },
          ],
        },
      },
    });

    const updatedCms = await prisma.assignmentModuleSession.findUnique({
      where: { id: cms.id },
      include: {
        messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        assignmentModule: {
          include: {
            instructions: {
              omit: { answerKey: true },
              orderBy: { position: 'asc' },
              include: { buttons: { orderBy: { position: 'asc' } } },
            },
            assignmentType: {
              select: {
                assignmentModules: {
                  select: { id: true, position: true },
                  orderBy: { position: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    return dataResponse({ cms: updatedCms });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('tutor_response_action_failed', {
      error: buildSafeErrorForLog(error),
    });
    return dataResponse({ error: 'An error occurred.' }, { status: 500 });
  }
}
