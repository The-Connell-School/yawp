import { invariant } from '@epic-web/invariant';
import { withoutHiddenScoreStep } from '~/domain/ap-lang/score-step';
import { data as dataResponse, type ActionFunctionArgs } from 'react-router';
import { validationError, parseFormData } from '@rvf/react-router';
import { z } from 'zod';
import { zfd } from 'zod-form-data';
import { requireMembership, requireUserId } from '~/utils/auth.server.js';
import { prisma } from '~/utils/db.server.js';
import {
  documentAuthorOwnSessionWhere,
  getIsPlatformAdmin,
} from '~/utils/document-access.server';
import { isApHistorySnapshot } from '~/domain/ap-history/schema';
import { resolveApHistoryInstructionPrompt } from '../../../../../packages/prisma/scripts/ap-history-module-data';
import omit from 'lodash/omit';

const validator = z.object({
  incrementButtonText: z.string().optional(),
  instructionsCompleted: z.union([
    z.object({ increment: zfd.numeric() }),
    z.object({ decrement: zfd.numeric() }),
    zfd.numeric(),
  ]),
});

function sortInstructionsByPosition<T extends { position?: number | null }>(
  instructions: T[]
) {
  return instructions
    .map((instruction, index) => ({ instruction, index }))
    .sort((a, b) => {
      const aPosition = a.instruction.position;
      const bPosition = b.instruction.position;
      if (typeof aPosition === 'number' && typeof bPosition === 'number') {
        return aPosition === bPosition
          ? a.index - b.index
          : aPosition - bPosition;
      }
      if (typeof aPosition === 'number') return -1;
      if (typeof bPosition === 'number') return 1;
      return a.index - b.index;
    })
    .map(({ instruction }) => instruction);
}

export async function action({ request, params }: ActionFunctionArgs) {
  invariant(params.id, 'Missing cms id');
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  const isAdmin = await getIsPlatformAdmin(userId);
  const { error, data } = await parseFormData(request, validator);
  if (error) return validationError(error);

  // Scoped to the caller's OWN session, which on a solo document is the owner's
  // and on a shared draft is that one student's. Not owner-scope: a co-author
  // would 404 on a group draft. Not author-scope either: that would let one
  // student write into their partner's transcript. Teachers read student work
  // elsewhere; nobody but the student writes into it here.
  const cms = await prisma.assignmentModuleSession.findFirst({
    where: {
      id: params.id,
      ...documentAuthorOwnSessionWhere({ profileId: profile.id, isAdmin }),
    },
    include: {
      assignmentModule: {
        include: {
          instructions: {
            omit: { answerKey: true },
            orderBy: { position: 'asc' },
            include: { buttons: { orderBy: { position: 'asc' } } },
          },
        },
      },
      document: {
        select: {
          apHistorySnapshot: true,
          assignment: { select: { apHistorySnapshot: true, scoreStepEnabled: true } },
        },
      },
    },
  });

  if (!cms) {
    return dataResponse(
      { error: 'No assignment module session found.' },
      { status: 404 }
    );
  }

  const instructions = sortInstructionsByPosition(
    cms.assignmentModule.instructions
  );
  const instructionsLength = instructions.length;
  const currentInstruction = instructions[cms.instructionsCompleted];
  const nextInstructionRecord = instructions[cms.instructionsCompleted + 1];

  // DBQ and LEQ advance into separately authored step messages. When the
  // document carries an AP History snapshot, pick the bubble matching its essay
  // type; otherwise fall back to the shared stored prompt.
  const apHistorySnapshot =
    cms.document?.apHistorySnapshot ??
    cms.document?.assignment?.apHistorySnapshot;
  const nextInstructionContent =
    nextInstructionRecord && isApHistorySnapshot(apHistorySnapshot)
      ? (resolveApHistoryInstructionPrompt(
          apHistorySnapshot.essayType,
          cms.assignmentModule.title,
          nextInstructionRecord.title
        ) ?? nextInstructionRecord.prompt)
      : nextInstructionRecord?.prompt;

  const isIncrementing =
    typeof data.instructionsCompleted === 'object' &&
    'increment' in data.instructionsCompleted;

  const hasCompletedAllInstructions =
    cms.instructionsCompleted >= instructionsLength;
  const canCreateMessages =
    isIncrementing &&
    !hasCompletedAllInstructions &&
    currentInstruction &&
    nextInstructionRecord;

  const clampedInstructionsCompleted =
    typeof data.instructionsCompleted === 'number'
      ? Math.max(0, Math.min(data.instructionsCompleted, instructionsLength))
      : undefined;

  const updateData: Record<string, unknown> = {
    updatedAt: new Date(),
    ...omit(data, ['incrementButtonText']),
    ...(clampedInstructionsCompleted !== undefined
      ? { instructionsCompleted: clampedInstructionsCompleted }
      : {}),
    ...(canCreateMessages
      ? {
          messages: {
            createMany: {
              data: [
                {
                  content: data.incrementButtonText ?? 'Ready!',
                  agent: 'user',
                  instructionId: currentInstruction.id,
                },
                {
                  content: nextInstructionContent ?? nextInstructionRecord.prompt,
                  agent: 'assistant',
                  instructionId: nextInstructionRecord.id,
                },
              ],
            },
          },
        }
      : {}),
  };

  // Write against the id the scoped lookup returned, never the raw param.
  await prisma.assignmentModuleSession.update({
    where: { id: cms.id },
    data: updateData,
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
                where: { deletedAt: null },
                select: { id: true, position: true },
                orderBy: { position: 'asc' },
              },
            },
          },
        },
      },
    },
  });

  return dataResponse(
    {
      cms: withoutHiddenScoreStep(
        updatedCms,
        cms.document?.assignment?.scoreStepEnabled
      ),
    },
    { status: 200 }
  );
}
