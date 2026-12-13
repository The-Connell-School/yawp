import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

let monthlyEnabled = false;
const beginMonthlyOperation = mock();
const finishMonthlyOperation = mock();
const failMonthlyOperation = mock();
mock.module('~/domain/free-tier/monthly-policy.server', () => ({
  monthlyFreeTierPolicy: async () => ({
    enabled: monthlyEnabled,
    lessonPlannerMeteringEnabled: monthlyEnabled,
    limits: { reporterMonthly: 2, lessonPlannerMonthly: 5 },
  }),
}));
mock.module('~/domain/free-tier/monthly-operations.server', () => ({
  beginMonthlyOperation,
  finishMonthlyOperation,
  failMonthlyOperation,
  replayMonthlyOperation: async () => null,
  monthlyOperationResponse: (result: any) =>
    Response.json(result.payload ?? { error: result.kind }, {
      status:
        result.kind === 'replay'
          ? 200
          : result.kind === 'exhausted'
            ? 403
            : 409,
    }),
}));

const getLLMCompletion = mock();
const requireMutableRequest = mock();
const requireLessonPlannerAccess = mock();
const handleLessonPlannerToolCall = mock();
const reserveAiRequest = mock();
const getLessonPlannerReviewFlags = mock();
class AiFreeTierBudgetExceededError extends Error {}
class AiRateLimitError extends Error {
  constructor(
    readonly retryAfterSeconds: number,
    readonly scope: 'membership' | 'organization' = 'membership'
  ) {
    super('rate limited');
  }
}

function systemText(system: unknown): string {
  if (typeof system === 'string') return system;
  if (Array.isArray(system)) {
    return system
      .map((block) =>
        block && typeof block === 'object' && 'text' in block
          ? String((block as { text: string }).text)
          : ''
      )
      .join('\n');
  }
  return '';
}

const prisma = {
  lessonPlanConversation: {
    findFirst: mock(),
    create: mock(),
    update: mock(),
  },
  lessonPlanMessage: {
    create: mock(),
    findFirst: mock(),
  },
  lessonPlanUnit: {
    findFirst: mock(async () => null),
    create: mock(),
  },
  classAssignment: {
    findFirst: mock(),
  },
  // Read on every turn to find out whether this teacher can assign an exit
  // ticket. No classes is the honest default for a mocked teacher: it resolves
  // to no exit ticket type without reaching any further.
  class: {
    findMany: mock(),
  },
  lessonPlanUploadPicture: { findMany: mock(async () => []), create: mock(), updateMany: mock(async () => ({ count: 0 })) },
  $transaction: mock(),
};

// Process-wide module mock: keep the other auth.server exports the sibling
// lesson-planner tests rely on, whichever file happens to load first.
mock.module('~/utils/auth.server', () => ({
  requireMutableRequest,
  requireUserId: mock(),
  requireMembership: mock(),
}));
mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/domain/free-tier/locked-preview.server', () => ({
  organizationHasPendingFreeTierLessonPlannerMetering: async () => false,
}));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  getLessonPlannerReviewFlags,
}));
mock.module('~/domain/assignment-types/exit-ticket-builder-v3-gate.server', () => ({
  isExitTicketBuilderV3Enabled: async () => false,
}));
mock.module('~/utils/lesson-planner/lesson-planner-access.server', () => ({
  requireLessonPlannerAccess,
}));
const withResolvedPictures = mock();
mock.module('~/domain/lesson-planner/picture-lookup.server', () => ({ withResolvedPictures }));
// The fact check is a model call of its own, tested on its own; here it is off.
mock.module('~/domain/lesson-planner/fact-check-model.server', () => ({ factCheckCall: () => undefined }));
mock.module('~/domain/lesson-planner/picture-shelf.server', () => ({ pictureShelf: {} }));
mock.module('~/domain/lesson-planner/lesson-planner-tools.server', () => ({
  handleLessonPlannerToolCall,
  LESSON_PLANNER_TOOLS: [{ name: 'list_classes' }],
}));
mock.module('~/utils/getLLMCompletion', () => ({
  AgentType: { Assistant: 'assistant', User: 'user' },
  getLLMCompletion,
}));
mock.module('~/utils/ai-admission.server', () => ({
  AiRateLimitError,
  aiAdmissionErrorResponse: (error: unknown) =>
    error instanceof AiFreeTierBudgetExceededError
      ? Response.json(
          {
            error:
              'Free-tier AI is paused because the current budget has been reached.',
          },
          { status: 402 }
        )
      : null,
  reserveAiRequest,
}));

const { action } = await import('./route');

afterAll(() => {
  mock.restore();
});

/**
 * The plain (unstreamed) turn's body. The action's return type now also covers
 * the streamed Response, which has no `.data` on it.
 */
function jsonResult(response: unknown) {
  return response as {
    data: any;
    init?: { status?: number; headers?: Record<string, string> };
  };
}

function formRequest(fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  return new Request('http://localhost/api/domain/lesson-planner', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
}

const access = {
  userId: 'user-1',
  membership: {
    id: 'teacher-1',
    role: 'TEACHER',
    isOrgOwner: false,
    organization: {
      id: 'org-1',
      name: 'Test Org',
      plan: 'SCHOOL',
      numOfTeacherSeats: 10,
      writingPracticeEnabled: true,
    },
  },
  isTeacher: true,
  allowed: true,
};

beforeEach(() => {
  monthlyEnabled = false;
  beginMonthlyOperation
    .mockReset()
    .mockResolvedValue({ kind: 'reserved', name: 'operation', operation: {} });
  finishMonthlyOperation.mockReset().mockResolvedValue(undefined);
  failMonthlyOperation.mockReset().mockResolvedValue(undefined);
  getLLMCompletion.mockReset();
  requireMutableRequest.mockReset().mockResolvedValue(undefined);
  requireLessonPlannerAccess.mockReset().mockResolvedValue(access);
  handleLessonPlannerToolCall.mockReset();
  reserveAiRequest.mockReset().mockResolvedValue(undefined);
  getLessonPlannerReviewFlags.mockReset().mockResolvedValue({
    intakeV2: false,
    stackV2: false,
    deckV2: false,
    stackPanel: false,
    planExportV2: false,
    stackV3: false,
    share: false,
    runShow: false,
    templates: false,
    deckGallery: false,
    uploads: false,
  });
  prisma.class.findMany.mockReset().mockResolvedValue([]);
  prisma.lessonPlanConversation.findFirst.mockReset();
  prisma.lessonPlanConversation.create.mockReset();
  prisma.lessonPlanConversation.update.mockReset();
  prisma.lessonPlanMessage.create
    .mockReset()
    .mockResolvedValue({ id: 'msg-assistant' });
  prisma.lessonPlanMessage.findFirst.mockReset().mockResolvedValue(null);
  prisma.lessonPlanUnit.create.mockReset().mockResolvedValue({ id: 'unit-1' });
  prisma.classAssignment.findFirst.mockReset().mockResolvedValue(null);
  prisma.$transaction.mockReset();
  prisma.$transaction.mockImplementation(
    async (callback: (client: typeof prisma) => unknown) => callback(prisma)
  );
});

describe('api.domain.lesson-planner action', () => {
  test('creates a conversation and persists both turns on first message', async () => {
    getLLMCompletion.mockResolvedValue('Here is your lesson.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'Lesson on conclusion paragraphs' }),
    } as any);
    const body = jsonResult(response).data;

    expect(body.conversationId).toBe('plan-1');
    expect(body.reply).toBe('Here is your lesson.');
    expect(body.isNewConversation).toBe(true);

    const createArg =
      prisma.lessonPlanConversation.create.mock.calls[0][0].data;
    expect(createArg.membershipId).toBe('teacher-1');
    expect(createArg.organizationId).toBe('org-1');
    expect(createArg.title).toBe('Lesson on conclusion paragraphs');

    const created = prisma.lessonPlanMessage.create.mock.calls.map(
      (call: any) => call[0].data
    );
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({
      role: 'user',
      content: 'Lesson on conclusion paragraphs',
    });
    expect(created[1]).toMatchObject({
      role: 'assistant',
      content: 'Here is your lesson.',
    });
    // Explicit, strictly-increasing timestamps: the DB default would tie two
    // rows written in the same transaction and leave replay order ambiguous.
    expect(created[1].createdAt.getTime()).toBeGreaterThan(
      created[0].createdAt.getTime()
    );
  });

  test('returns the reply id so it can be kept without a reload', async () => {
    getLLMCompletion.mockResolvedValue('Here is your lesson.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'hi' }),
    } as any);

    expect(jsonResult(response).data.messageId).toBe('msg-assistant');
  });

  test('a picture beside the words (Nov 22): after the reply, the deck’s pictures are found and attached to the new lesson', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ foundPictures: true });
    withResolvedPictures.mockReset().mockResolvedValue({ reply: 'The deck, with pictures.', ids: ['ckfound00001'], counts: { wanted: 2, filled: 1, reused: 0, empty: 1 }, empty: [{ subject: 'x', why: 'none' }] });
    prisma.lessonPlanUploadPicture.updateMany.mockClear();
    getLLMCompletion.mockResolvedValue('The deck.');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({ request: formRequest({ message: 'America in 1955, day 1' }) } as any);

    // No picture tool for the model: Yawp! fills what the deck asks for.
    expect(getLLMCompletion.mock.calls[0][0].tools.map((tool: { name: string }) => tool.name)).not.toContain('find_pictures');
    expect(withResolvedPictures.mock.calls[0][0]).toBe('The deck.');
    expect(withResolvedPictures.mock.calls[0][1]).toEqual({ membershipId: 'teacher-1', conversationId: null });
    // The picture editor and the second look go with it (Nov 22, night), the whole step inside sixteen seconds.
    const deps = withResolvedPictures.mock.calls[0][2];
    expect(typeof deps.name).toBe('function');
    expect(typeof deps.look).toBe('function');
    expect(deps.deadlineMs).toBe(32_000);
    // The lesson is written after the reply: the pictures are kept without one, then attached.
    expect(prisma.lessonPlanUploadPicture.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['ckfound00001'] }, membershipId: 'teacher-1', conversationId: null, uploadId: null },
      data: { conversationId: 'plan-1' },
    });
    const stored = prisma.lessonPlanMessage.create.mock.calls.map((call: any[]) => call[0].data.content);
    expect(stored).toContain('The deck, with pictures.');
  });

  test('pictures that fail never fail the lesson', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ foundPictures: true });
    withResolvedPictures.mockReset().mockRejectedValue(new Error('column "subject" does not exist'));
    getLLMCompletion.mockResolvedValue('The deck.');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    const response = await action({ request: formRequest({ message: 'America in 1955, day 1' }) } as any);
    expect(jsonResult(response).data.messageId).toBe('msg-assistant');
  });

  test('cold writes (Dec 9): with the flag, the planner is told how to plan one with the tutor off', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ coldWrite: true });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'A cold write on Of Mice and Men' }) } as any);
    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).toContain('Cold writes:');
  });

  test('one class starter (Dec 9): with the flag, the planner offers one with two more on request', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ oneStarter: true });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'A lesson on Night, pages 1-6' }) } as any);
    const text = systemText(getLLMCompletion.mock.calls[0][0].system);
    expect(text).toContain('Offer one prompt');
    expect(text).not.toContain('Offer three, not one.');
  });

  test('folded steps (Dec 9): with the progressive flag, teacher moves come in short labelled sections', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ progressive: true });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'A lesson on Night, pages 1-6' }) } as any);
    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).toContain('Teacher moves, broken up:');
  });

  test('how many days (Dec 9): a unit whose length is not said asks for it', async () => {
    getLessonPlannerReviewFlags.mockResolvedValue({ intakeV2: true, unitDays: true });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'Plan a unit introducing Night' }) } as any);
    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).toContain('`days` — bare: how many class periods the unit runs');
  });

  test('how many days: not asked when the request says it, or without the flag', async () => {
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    getLessonPlannerReviewFlags.mockResolvedValue({ intakeV2: true, unitDays: true });
    await action({ request: formRequest({ message: 'Plan an 8-day unit introducing Night' }) } as any);
    getLessonPlannerReviewFlags.mockResolvedValue({ intakeV2: true, unitDays: false });
    await action({ request: formRequest({ message: 'Plan a unit introducing Night' }) } as any);
    for (const call of getLLMCompletion.mock.calls) {
      expect(systemText(call[0].system)).not.toContain('`days` — bare');
    }
  });

  test('cold writes: without the flag, the planner is told nothing new', async () => {
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'A cold write on Of Mice and Men' }) } as any);
    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).not.toContain('Cold writes:');
  });

  test('without the flag, no pictures are looked for', async () => {
    withResolvedPictures.mockReset();
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'hi' }) } as any);
    expect(withResolvedPictures).not.toHaveBeenCalled();
  });

  test('passes the planner tool allowlist and a teacher-scoped context to the LLM', async () => {
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({ request: formRequest({ message: 'hi' }) } as any);

    const llmArgs = getLLMCompletion.mock.calls[0][0];
    expect(llmArgs.tools).toEqual([{ name: 'list_classes' }]);
    expect(llmArgs.metadata.feature).toBe('lesson-planner');
    expect(llmArgs.logPayload).toBe('metadata-only');
    expect(llmArgs.allowFallbackProvider).toBe(false);
    expect(llmArgs.signal).toBeInstanceOf(AbortSignal);
    // Room to walk the catalog: class report, a Daily Pages search, a writing
    // lesson lookup, and the Lounge can all be needed for one plan.
    expect(llmArgs.maxToolRounds).toBeGreaterThanOrEqual(8);
    // Lessons now quote real lesson text and speaker notes; a tight ceiling
    // truncates mid-handout, which reads to a teacher as bad material.
    expect(llmArgs.maxTokens).toBeGreaterThanOrEqual(8_000);

    llmArgs.handleToolCall('list_classes', { a: 1 });
    expect(handleLessonPlannerToolCall).toHaveBeenCalledWith(
      'list_classes',
      { a: 1 },
      {
        membershipId: 'teacher-1',
        organizationId: 'org-1',
        writingPracticeEnabled: true,
      }
    );
    expect(systemText(llmArgs.system)).toContain('yawp-practice');
  });

  test('lets a school with Writing Practice assign practice from a lesson', async () => {
    requireLessonPlannerAccess.mockResolvedValue({
      ...access,
      membership: {
        ...access.membership,
        organization: {
          ...access.membership.organization,
          writingPracticeEnabled: true,
        },
      },
    });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({ request: formRequest({ message: 'hi' }) } as any);

    const llmArgs = getLLMCompletion.mock.calls[0][0];
    expect(systemText(llmArgs.system)).toContain('yawp-practice');
    llmArgs.handleToolCall('list_writing_lessons', {});
    expect(handleLessonPlannerToolCall).toHaveBeenCalledWith(
      'list_writing_lessons',
      {},
      expect.objectContaining({ writingPracticeEnabled: true })
    );
  });

  test('reserves admission under its own feature budget', async () => {
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({ request: formRequest({ message: 'hi' }) } as any);

    expect(reserveAiRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        membershipId: 'teacher-1',
        organizationId: 'org-1',
        feature: 'lesson-planner',
      })
    );
  });

  test("a deck asked for on the stack is kept as the stack's turn (Brian's run 6, item 2)", async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: [{ role: 'assistant', content: 'earlier plan' }],
    });
    getLLMCompletion.mockResolvedValue('Here is your deck.');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({
        message: 'Build the slide deck from my stack',
        conversationId: 'plan-9',
        surface: 'stack',
      }),
    } as any);

    expect(jsonResult(response).data.messageId).toBe('msg-assistant');
    const created = prisma.lessonPlanMessage.create.mock.calls.map((call: any) => call[0].data);
    expect(created.map((data: any) => data.surface)).toEqual(['stack', 'stack']);
  });

  test('a lesson the teacher renamed keeps its name when a plan arrives (Oct 24 handoff, task 8)', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      title: 'Building a Thesis from Evidence',
      packetTitle: null,
      originalTitle: 'Write an essay about The Catcher in the Rye',
      messages: [{ role: 'user', content: 'Write an essay about The Catcher in the Rye' }],
    });
    getLLMCompletion.mockResolvedValue('## Lesson Plan: Conclusions that land\n\n## Sequence\n\nGo');
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'plan it', conversationId: 'plan-9' }) } as any);
    const updates = prisma.lessonPlanConversation.update.mock.calls.map((call: any) => call[0].data);
    expect(updates.some((data: any) => 'title' in data)).toBe(false);
  });

  test('a stack turn needs a lesson to belong to', async () => {
    const response = await action({
      request: formRequest({ message: 'Build the slide deck from my stack', surface: 'stack' }),
    } as any);
    expect(jsonResult(response).init?.status).toBe(400);
    expect(getLLMCompletion).not.toHaveBeenCalled();
  });

  test('a chat turn has no surface', async () => {
    getLLMCompletion.mockResolvedValue('Here is your lesson.');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});
    await action({ request: formRequest({ message: 'hi' }) } as any);
    const created = prisma.lessonPlanMessage.create.mock.calls.map((call: any) => call[0].data);
    expect(created.map((data: any) => data.surface ?? null)).toEqual([null, null]);
  });

  test('continues an existing conversation with prior messages', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: [
        { role: 'assistant', content: 'earlier plan' },
        { role: 'user', content: 'earlier ask' },
      ],
    });
    getLLMCompletion.mockResolvedValue('follow-up plan');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({
        message: 'now make the deck',
        conversationId: 'plan-9',
      }),
    } as any);
    const body = jsonResult(response).data;

    expect(body.isNewConversation).toBe(false);
    expect(prisma.lessonPlanConversation.create).not.toHaveBeenCalled();
    const llmMessages = getLLMCompletion.mock.calls[0][0].messages;
    expect(llmMessages).toHaveLength(3);
    expect(llmMessages[0]).toMatchObject({
      role: 'user',
      content: 'earlier ask',
    });
    expect(llmMessages[2]).toMatchObject({
      role: 'user',
      content: 'now make the deck',
    });

    const findArg = prisma.lessonPlanConversation.findFirst.mock.calls[0][0];
    expect(findArg.where).toMatchObject({
      id: 'plan-9',
      membershipId: 'teacher-1',
      deletedAt: null,
    });
    expect(findArg.include.messages).toMatchObject({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 80,
    });
  });

  test('bounds long histories: every teacher message, older replies as their outline', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: Array.from({ length: 20 }, (_, index) => ({
        role: index % 2 ? 'user' : 'assistant',
        content: `${index}-${'x'.repeat(2_000)}`,
      })),
    });
    getLLMCompletion.mockResolvedValue('bounded');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({ message: 'new', conversationId: 'plan-9' }),
    } as any);

    const llmMessages = getLLMCompletion.mock.calls[0][0].messages;
    // Brian's run 5 (item 2): nothing is dropped; older replies are shortened
    // to their outline, and every teacher message is there in full.
    expect(llmMessages).toHaveLength(21);
    expect(
      llmMessages.reduce(
        (total: number, message: { content: string }) =>
          total + message.content.length,
        0
      )
    ).toBeLessThanOrEqual(36_000 + 10 * 400);
    expect(llmMessages.filter((message: { role: string; content: string }) => message.role === 'user' && message.content.length > 2_000)).toHaveLength(10);
    expect(llmMessages.some((message: { role: string; content: string }) => message.role === 'assistant' && message.content.includes('shortened to its outline'))).toBe(true);
    expect(llmMessages.at(-1)).toMatchObject({ role: 'user', content: 'new' });
  });

  test('records the Class Summary next step a session was opened from', async () => {
    prisma.classAssignment.findFirst.mockResolvedValue({ id: 'ca-1' });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({ message: 'hi', originClassAssignmentId: 'ca-1' }),
    } as any);

    // The origin is only trusted after it is re-checked against the teacher's
    // own classes.
    expect(
      prisma.classAssignment.findFirst.mock.calls[0][0].where
    ).toMatchObject({
      id: 'ca-1',
      class: { teachers: { some: { id: 'teacher-1' } } },
    });
    expect(
      prisma.lessonPlanConversation.create.mock.calls[0][0].data
        .originClassAssignmentId
    ).toBe('ca-1');
  });

  test('drops an origin that does not belong to the teacher', async () => {
    prisma.classAssignment.findFirst.mockResolvedValue(null);
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({
        message: 'hi',
        originClassAssignmentId: 'someone-elses',
      }),
    } as any);

    expect(
      prisma.lessonPlanConversation.create.mock.calls[0][0].data
        .originClassAssignmentId
    ).toBeNull();
  });

  test('rejects oversized messages before calling the model', async () => {
    const response = await action({
      request: formRequest({ message: 'x'.repeat(6_001) }),
    } as any);

    expect(jsonResult(response).init?.status).toBe(422);
    expect(getLLMCompletion).not.toHaveBeenCalled();
  });

  test('free-tier budget denial creates no planner conversation, messages, units or provider output', async () => {
    reserveAiRequest.mockRejectedValueOnce(new AiFreeTierBudgetExceededError());
    const result = (await action({
      request: formRequest({ message: 'plan a lesson' }),
    } as any)) as Response;
    expect(result.status).toBe(402);
    expect(await result.json()).toMatchObject({
      error: expect.stringContaining('budget'),
    });
    expect(getLLMCompletion).not.toHaveBeenCalled();
    expect(prisma.lessonPlanConversation.create).not.toHaveBeenCalled();
    expect(prisma.lessonPlanMessage.create).not.toHaveBeenCalled();
    expect(prisma.lessonPlanUnit.create).not.toHaveBeenCalled();
    expect(handleLessonPlannerToolCall).not.toHaveBeenCalled();
  });

  test('rate-limits rapid planner requests per teacher', async () => {
    reserveAiRequest.mockRejectedValueOnce(new AiRateLimitError(60));

    const response = await action({
      request: formRequest({ message: 'one more' }),
    } as any);

    expect(jsonResult(response).init?.status).toBe(429);
    expect(jsonResult(response).init?.headers).toMatchObject({
      'Retry-After': '60',
    });
    expect(getLLMCompletion).not.toHaveBeenCalled();
  });

  test('does not expose provider errors to the client', async () => {
    getLLMCompletion.mockRejectedValue(
      new Error('provider-secret request identifier')
    );

    const response = await action({
      request: formRequest({ message: 'hi' }),
    } as any);

    expect(jsonResult(response).init?.status).toBe(500);
    expect(JSON.stringify(jsonResult(response).data)).not.toContain(
      'provider-secret'
    );
    expect(prisma.lessonPlanConversation.create).not.toHaveBeenCalled();
  });

  test('a planner call that fails early is tried once more, quietly (preview, Nov 22: two of three failures came in 5 and 22 seconds)', async () => {
    getLLMCompletion.mockReset().mockRejectedValueOnce(new Error('overloaded')).mockResolvedValue('The lesson.');
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1', messages: [] });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({ request: formRequest({ message: 'hi' }) } as any);

    expect(jsonResult(response).init?.status).toBeUndefined();
    expect(jsonResult(response).data.reply).toBe('The lesson.');
    expect(getLLMCompletion).toHaveBeenCalledTimes(2);
  });

  test('a planner call that keeps failing is tried twice at most, and the teacher gets the plain failure', async () => {
    getLLMCompletion.mockReset().mockRejectedValue(new Error('overloaded'));

    const response = await action({ request: formRequest({ message: 'hi' }) } as any);

    expect(jsonResult(response).init?.status).toBe(500);
    expect(getLLMCompletion).toHaveBeenCalledTimes(2);
  });

  test('never accepts a client request to transfer planner data to fallback', async () => {
    const response = await action({
      request: formRequest({ message: 'hi', llmRetry: 'fallback' }),
    } as any);

    expect(jsonResult(response).init?.status).toBe(422);
    expect(getLLMCompletion).not.toHaveBeenCalled();
  });

  test('tells the model which of its past decks never rendered', async () => {
    const stale = `Here's the deck.\n\n\`\`\`yawp-slides\n${JSON.stringify({
      title: 'Deck',
      slides: [{ layout: 'bullets', title: 'Nothing' }],
    })}\n\`\`\``;
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: [{ role: 'assistant', content: stale }],
    });
    getLLMCompletion.mockResolvedValue('Rebuilding it now.');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({
        message: 'the slides are not working',
        conversationId: 'plan-9',
      }),
    } as any);

    const [replayed] = getLLMCompletion.mock.calls[0][0].messages;
    // Otherwise it reads its own JSON, decides the deck shipped, and tells the
    // teacher to scroll down and look for it.
    expect(replayed.content).not.toContain('"slides"');
    expect(replayed.content).toContain('failed validation');
    expect(replayed.content).toContain("Here's the deck.");
  });

  test('gives a rejected slide deck one repair pass before storing it', async () => {
    const broken = {
      title: 'Conclusions',
      slides: [{ layout: 'bullets', title: 'What a conclusion does' }],
    };
    const fixed = {
      title: 'Conclusions',
      slides: [
        {
          layout: 'bullets',
          title: 'What a conclusion does',
          bullets: ['Answers "so what?"'],
          speakerNotes: 'Ask for their last sentences first.',
        },
      ],
    };
    getLLMCompletion
      .mockResolvedValueOnce(
        `Here's the lesson.\n\n\`\`\`yawp-slides\n${JSON.stringify(
          broken
        )}\n\`\`\``
      )
      .mockResolvedValueOnce(JSON.stringify(fixed));
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'make me a deck' }),
    } as any);
    const body = jsonResult(response).data;

    expect(getLLMCompletion).toHaveBeenCalledTimes(2);
    // The repair pass is a plain completion — no tools, no catalog rounds.
    const repairArgs = getLLMCompletion.mock.calls[1][0];
    expect(repairArgs.tools).toBeUndefined();
    expect(repairArgs.messages[0].content).toContain('speakerNotes');
    // The reason is schema vocabulary, so it is safe to keep in the log even
    // though planner payloads are redacted.
    expect(repairArgs.metadata.deckFailure).toContain('slides.0.speakerNotes');

    expect(body.reply).toContain('Ask for their last sentences first.');
    const stored = prisma.lessonPlanMessage.create.mock.calls[1][0].data;
    expect(stored.content).toContain('Ask for their last sentences first.');
  });

  test('does not spend a repair pass on a deck that already validates', async () => {
    getLLMCompletion.mockResolvedValue(
      `Deck below.\n\n\`\`\`yawp-slides\n${JSON.stringify({
        title: 'Deck',
        slides: [
          { layout: 'statement', title: 'A', body: 'B', speakerNotes: 'C' },
        ],
      })}\n\`\`\``
    );
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({ request: formRequest({ message: 'deck please' }) } as any);

    expect(getLLMCompletion).toHaveBeenCalledTimes(1);
  });

  test('still delivers the lesson when the repair pass fails', async () => {
    const reply = `Here's the lesson.\n\n\`\`\`yawp-slides\n${JSON.stringify({
      title: 'Deck',
      slides: [{ layout: 'bullets', title: 'Nothing' }],
    })}\n\`\`\``;
    getLLMCompletion
      .mockResolvedValueOnce(reply)
      .mockRejectedValueOnce(new Error('provider-secret timeout'));
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'deck please' }),
    } as any);

    expect(jsonResult(response).init?.status).toBeUndefined();
    expect(jsonResult(response).data.reply).toBe(reply);
  });

  test('strips a link the catalog never handed back', async () => {
    // The planner invents Lounge material that sounds entirely real, and the
    // teacher finds out it goes nowhere in front of a class.
    handleLessonPlannerToolCall.mockResolvedValue(
      JSON.stringify({
        trainings: [
          { title: 'Body Paragraphs', href: '/app/teacher-trainings/t1' },
        ],
      })
    );
    getLLMCompletion.mockImplementation(async ({ handleToolCall }: any) => {
      if (handleToolCall) await handleToolCall('list_lounge_materials', {});
      return (
        'Project [Body Paragraphs](/app/teacher-trainings/t1) for the mini-lesson.\n' +
        'Hand out [Citing & Integrating Quotations](/app/resources/citing).'
      );
    });
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'plan a lesson' }),
    } as any);

    const expected =
      'Project [Body Paragraphs](/app/teacher-trainings/t1) for the mini-lesson.\n' +
      'Hand out Citing & Integrating Quotations.';
    expect(jsonResult(response).data.reply).toBe(expected);
    // The dead link never enters the conversation's history either.
    const stored = prisma.lessonPlanMessage.create.mock.calls.map(
      (call: any) => call[0].data
    );
    expect(stored[1].content).toBe(expected);
  });

  test('returns 404 when a conversationId does not belong to the teacher', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue(null);

    const response = await action({
      request: formRequest({ message: 'hi', conversationId: 'not-mine' }),
    } as any);

    expect(jsonResult(response).init?.status).toBe(404);
    expect(getLLMCompletion).not.toHaveBeenCalled();
    expect(reserveAiRequest).not.toHaveBeenCalled();
  });
});

describe('api.domain.lesson-planner action — building one day of a unit', () => {
  const unitBlock = [
    '```yawp-unit',
    JSON.stringify({
      title: 'Writing the literary analysis paragraph',
      endsWith: 'One analysis paragraph on a passage they choose',
      days: [
        {
          day: 1,
          title: 'What a claim is',
          objective: 'Tell a claim apart from a summary',
          students: 'Sort ten sentences',
          buildsTo: 'They need a claim before they can support one',
        },
        {
          day: 2,
          title: 'Evidence that earns its place',
          objective: 'Choose the quote that proves the claim',
          students: 'Match claims to the strongest of three quotes',
          minutes: 50,
        },
      ],
    }),
    '```',
  ].join('\n');

  /**
   * The conversation lookups the action makes, dispatched on the shape of the
   * where clause rather than on call order — the order is an implementation
   * detail and asserting on it makes the test break for the wrong reasons.
   */
  function stubConversations({
    mapConversation = { id: 'map-conv', unitId: 'unit-1' },
    existingDay = null,
  }: {
    mapConversation?: { id: string; unitId: string | null } | null;
    existingDay?: { id: string } | null;
  } = {}) {
    prisma.lessonPlanConversation.findFirst.mockImplementation(
      async (args: any) => {
        const where = args?.where ?? {};
        // The map's own conversation, loaded at the top of the action and
        // again by openUnitDay to find the unit.
        if (where.id === 'map-conv') {
          return mapConversation
            ? { ...mapConversation, messages: [], materials: [] }
            : null;
        }
        // openUnitDay looking for an already-built day.
        if (where.unitDay !== undefined && where.unitDay !== null) {
          return existingDay;
        }
        // loadUnitMap: the map conversation, found through the unit.
        if (where.unitId && where.unitDay === null) {
          return {
            messages: [{ content: `Here is the arc.\n\n${unitBlock}` }],
          };
        }
        // The day's own conversation, reloaded so its history is its own.
        if (where.id === 'day-2') {
          return {
            id: 'day-2',
            unitId: 'unit-1',
            unitDay: 2,
            messages: [],
            materials: [],
          };
        }
        return null;
      }
    );
  }

  test('writes the day into its own conversation, not the map thread', async () => {
    // A day is a whole lesson; stacking eight of them onto the map's thread is
    // what made a unit's packet unteachable.
    stubConversations();
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'day-2' });
    getLLMCompletion.mockResolvedValue('## Evidence that earns its place');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({
        message: 'Build day 2 in full.',
        conversationId: 'map-conv',
        unitDay: '2',
        unitDayTitle: 'Evidence that earns its place',
      }),
    } as any);
    const body = jsonResult(response).data;

    expect(
      prisma.lessonPlanConversation.create.mock.calls[0][0].data
    ).toMatchObject({ unitId: 'unit-1', unitDay: 2 });
    // The client needs to move the teacher into the day it actually landed in.
    expect(body.conversationId).toBe('day-2');
    expect(body.unitDay).toBe(2);
    expect(body.openedNewDay).toBe(true);
  });

  test('hands the day’s place in the arc to the model', async () => {
    stubConversations();
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'day-2' });
    getLLMCompletion.mockResolvedValue('## Evidence that earns its place');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({
        message: 'Build day 2 in full.',
        conversationId: 'map-conv',
        unitDay: '2',
        unitDayTitle: 'Evidence that earns its place',
      }),
    } as any);

    const system = systemText(getLLMCompletion.mock.calls[0][0].system);
    const lower = system.toLowerCase();
    expect(lower).toContain('day 2 of 2');
    expect(lower).toContain('choose the quote that proves the claim');
    // The day before's own ending, found through the unit rather than by
    // scanning a transcript this conversation does not have.
    expect(lower).toContain('they need a claim before they can support one');
  });

  test('reopens a built day instead of building a second copy', async () => {
    stubConversations({ existingDay: { id: 'day-2' } });
    getLLMCompletion.mockResolvedValue('More on day 2.');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({
        message: 'Build day 2 in full.',
        conversationId: 'map-conv',
        unitDay: '2',
        unitDayTitle: 'Evidence that earns its place',
      }),
    } as any);
    const body = jsonResult(response).data;

    expect(prisma.lessonPlanConversation.create).not.toHaveBeenCalled();
    expect(body.conversationId).toBe('day-2');
    expect(body.openedNewDay).toBe(false);
  });

  test('creates a unit when a reply lays out a map', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue(null);
    prisma.lessonPlanConversation.create.mockResolvedValue({ id: 'plan-1' });
    getLLMCompletion.mockResolvedValue(`Here is the arc.\n\n${unitBlock}`);
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'Build me a unit plan.' }),
    } as any);
    const body = jsonResult(response).data;

    expect(prisma.lessonPlanUnit.create.mock.calls[0][0].data).toMatchObject({
      membershipId: 'teacher-1',
      title: 'Writing the literary analysis paragraph',
    });
    expect(body.unitId).toBe('unit-1');
  });

  test('adds no unit context to an ordinary lesson', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      unitId: null,
      unitDay: null,
      messages: [],
      materials: [],
    });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({
        message: 'What should the warm-up be?',
        conversationId: 'plan-9',
      }),
    } as any);

    const system = systemText(getLLMCompletion.mock.calls[0][0].system);
    expect(system.toLowerCase()).not.toContain(
      'building one day out of a unit'
    );
    expect(prisma.lessonPlanUnit.create).not.toHaveBeenCalled();
  });

  test('falls back to ordinary behaviour when the day has no unit to live in', async () => {
    // A conversation that never produced a map cannot place a day, and the
    // action should carry on rather than invent a container.
    stubConversations({ mapConversation: { id: 'map-conv', unitId: null } });
    getLLMCompletion.mockResolvedValue('ok');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({
        message: 'Build day 2 in full.',
        conversationId: 'map-conv',
        unitDay: '2',
        unitDayTitle: 'A day',
      }),
    } as any);
    const body = jsonResult(response).data;

    expect(prisma.lessonPlanConversation.create).not.toHaveBeenCalled();
    expect(body.conversationId).toBe('map-conv');
    expect(body.unitDay).toBeNull();
  });
});

/**
 * The progress stream.
 *
 * A lesson takes up to two minutes behind one spinner, which teachers read as
 * a hung page. The turn now reports what it is doing as it does it — but only
 * when asked, so the plain path stays exactly as it was.
 */
describe('api.domain.lesson-planner action — the progress stream', () => {
  async function streamEvents(fields: Record<string, string>) {
    const response = (await action({
      request: formRequest({ ...fields, stream: '1' }),
    } as any)) as Response;

    const text = await response.text();
    return {
      response,
      events: text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, any>),
    };
  }

  test('answers with a stream rather than one JSON body', async () => {
    getLLMCompletion.mockResolvedValue('## A lesson\n\nDo the thing.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const { response, events } = await streamEvents({ message: 'plan it' });

    expect(response.headers.get('content-type')).toContain(
      'application/x-ndjson'
    );
    expect(events.length).toBeGreaterThan(1);
  });

  test('says something before the model has answered anything', async () => {
    getLLMCompletion.mockResolvedValue('## A lesson\n\nDo the thing.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const { events } = await streamEvents({ message: 'plan it' });

    expect(events[0]).toMatchObject({ type: 'progress' });
    expect(events[0]!.label.length).toBeGreaterThan(0);
    expect(events[0]!.fraction).toBeGreaterThan(0);
  });

  test('ends with the same payload the plain path returns', async () => {
    getLLMCompletion.mockResolvedValue('## A lesson\n\nDo the thing.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const { events } = await streamEvents({ message: 'plan it' });
    const done = events.at(-1)!;

    expect(done.type).toBe('done');
    expect(done.status).toBe(200);
    expect(done.payload.reply).toContain('Do the thing.');
    expect(done.payload.conversationId).toBe('plan-1');
  });

  test('reports each lookup as the model makes it', async () => {
    handleLessonPlannerToolCall.mockResolvedValue(JSON.stringify({ ok: true }));
    // Two rounds of looking things up, then the lesson.
    getLLMCompletion.mockImplementation(async (params: any) => {
      await params.handleToolCall('list_classes', {});
      await params.handleToolCall('read_lounge_material', {});
      return '## A lesson\n\nDo the thing.';
    });
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const { events } = await streamEvents({ message: 'plan it' });
    const labels = events
      .filter((event) => event.type === 'progress')
      .map((event) => event.label);

    expect(labels).toContain('Looking at your classes');
    expect(labels).toContain('Reading a Lounge deck');
    // And the long stretch after the last lookup gets its own line.
    expect(labels.at(-1)).toBe('Writing the lesson');
  });

  test('the bar only ever moves forward', async () => {
    handleLessonPlannerToolCall.mockResolvedValue(JSON.stringify({ ok: true }));
    getLLMCompletion.mockImplementation(async (params: any) => {
      await params.handleToolCall('list_classes', {});
      await params.handleToolCall('get_class_grade_report', {});
      await params.handleToolCall('list_lounge_materials', {});
      return '## A lesson\n\nDo the thing.';
    });
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const { events } = await streamEvents({ message: 'plan it' });
    const fractions = events
      .filter((event) => event.type === 'progress')
      .map((event) => event.fraction as number);

    for (let index = 1; index < fractions.length; index += 1) {
      expect(fractions[index]!).toBeGreaterThanOrEqual(fractions[index - 1]!);
    }
    // Nothing before the reply is allowed to look finished.
    expect(Math.max(...fractions)).toBeLessThan(1);
  });

  /**
   * Headers are long gone by the time a streamed turn fails, so the failure
   * cannot be a 500. It travels in the last line instead, shaped like the
   * error the client already knows how to show.
   */
  test('carries a failure in the last line rather than dropping the stream', async () => {
    getLLMCompletion.mockRejectedValue(new Error('provider-secret timeout'));

    const { events } = await streamEvents({ message: 'plan it' });
    const done = events.at(-1)!;

    expect(done.type).toBe('done');
    expect(done.status).toBe(500);
    expect(done.payload.error).toBeTruthy();
    // The provider's words never reach a teacher.
    expect(JSON.stringify(events)).not.toContain('provider-secret');
  });

  test('returns planner failed copy for Anthropic invalid_request 400', async () => {
    const invalidRequest = Object.assign(new Error('Bad Request'), {
      name: 'BadRequestError',
      status: 400,
      error: { type: 'invalid_request_error' },
    });
    getLLMCompletion.mockRejectedValue(invalidRequest);

    const { events } = await streamEvents({ message: 'plan it' });
    const done = events.at(-1)!;

    expect(done.type).toBe('done');
    expect(done.status).toBe(500);
    expect(done.payload.error).toBe(
      'The lesson planner could not put that together. Please try again.'
    );
    expect(JSON.stringify(events)).not.toContain('invalid_request');
  });

  test('never asks the model anything when the stream was not requested', async () => {
    getLLMCompletion.mockResolvedValue('## A lesson\n\nDo the thing.');
    prisma.lessonPlanConversation.create.mockResolvedValue({
      id: 'plan-1',
      messages: [],
    });
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    const response = await action({
      request: formRequest({ message: 'plan it' }),
    } as any);

    // Still one JSON body, not a stream.
    expect(response instanceof Response).toBe(false);
    expect(jsonResult(response).data.reply).toContain('Do the thing.');
  });
});

describe("api.domain.lesson-planner action — the lesson's length (Brian's run 2, B1)", () => {
  test('keeps the length the teacher gave and tells the planner this turn', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: [{ role: 'assistant', content: 'Which class, and how long?' }],
      periodMinutes: null,
      lessonClassLabel: null,
    });
    getLLMCompletion.mockResolvedValue('Here is the plan.');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({
        message: 'For English 11 · Period 5, 50 minutes. Plan the whole period.',
        conversationId: 'plan-9',
      }),
    } as any);

    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).toContain(
      'This lesson is 50 minutes (English 11 · Period 5).'
    );
    const update = prisma.lessonPlanConversation.update.mock.calls[0][0];
    expect(update.data).toMatchObject({
      periodMinutes: 50,
      lessonClassLabel: 'English 11 · Period 5',
    });
  });

  test('remembers it on later turns, after the answer has scrolled away', async () => {
    prisma.lessonPlanConversation.findFirst.mockResolvedValue({
      id: 'plan-9',
      messages: [{ role: 'assistant', content: 'Here is the plan.' }],
      periodMinutes: 50,
      lessonClassLabel: 'English 11 · Period 5',
    });
    getLLMCompletion.mockResolvedValue('Here is the deck.');
    prisma.lessonPlanConversation.update.mockResolvedValue({});

    await action({
      request: formRequest({ message: 'Build the slide deck from my stack', conversationId: 'plan-9' }),
    } as any);

    expect(systemText(getLLMCompletion.mock.calls[0][0].system)).toContain(
      'This lesson is 50 minutes (English 11 · Period 5).'
    );
    const update = prisma.lessonPlanConversation.update.mock.calls[0][0];
    expect(update.data.periodMinutes).toBeUndefined();
  });
});

describe('monthly direct action admission', () => {
  test('zero/exhausted cap denies generation and persistence; pending duplicates return 409', async () => {
    monthlyEnabled = true;
    for (const kind of ['exhausted', 'pending', 'conflict']) {
      beginMonthlyOperation.mockResolvedValue({ kind });
      const result = (await action({
        request: formRequest({
          message: 'A counted request',
          requestId: 'same-request',
        }),
      } as any)) as Response;
      expect(result.status).toBe(kind === 'exhausted' ? 403 : 409);
    }
    expect(getLLMCompletion).not.toHaveBeenCalled();
    expect(reserveAiRequest).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  test('counted operations require an idempotency key', async () => {
    monthlyEnabled = true;
    const result = (await action({
      request: formRequest({ message: 'A counted request' }),
    } as any)) as any;
    expect(result.status).toBe(400);
    expect(beginMonthlyOperation).not.toHaveBeenCalled();
    expect(getLLMCompletion).not.toHaveBeenCalled();
  });
  test('successful retry returns saved response without provider, spend or persistence', async () => {
    monthlyEnabled = true;
    beginMonthlyOperation.mockResolvedValue({
      kind: 'replay',
      payload: { reply: 'Saved response', conversationId: 'saved' },
    });
    const result = (await action({
      request: formRequest({
        message: 'A counted request',
        requestId: 'same-request',
      }),
    } as any)) as Response;
    expect(await result.json()).toEqual({
      reply: 'Saved response',
      conversationId: 'saved',
    });
    expect(getLLMCompletion).not.toHaveBeenCalled();
    expect(reserveAiRequest).not.toHaveBeenCalled();
  });
  test('provider failure releases monthly reservation without committing a use', async () => {
    monthlyEnabled = true;
    getLLMCompletion.mockRejectedValue(new Error('provider unavailable'));
    await action({
      request: formRequest({
        message: 'A counted request',
        requestId: 'retry-me',
      }),
    } as any);
    expect(failMonthlyOperation).toHaveBeenCalledTimes(1);
    expect(finishMonthlyOperation).not.toHaveBeenCalled();
  });
});

test('streamed monthly admission and replay use the same terminal-event protocol as generated lessons', async () => {
  monthlyEnabled = true;
  for (const kind of ['exhausted', 'pending', 'conflict', 'replay']) {
    beginMonthlyOperation.mockResolvedValue({
      kind,
      ...(kind === 'replay'
        ? { payload: { reply: 'Saved lesson', conversationId: 'saved' } }
        : {}),
    });
    const response = (await action({
      request: formRequest({
        message: 'A counted request',
        requestId: 'stable-request',
        stream: '1',
      }),
    } as any)) as Response;
    expect(response.headers.get('content-type')).toContain(
      'application/x-ndjson'
    );
    const text = await response.text();
    expect(text.endsWith('\n')).toBe(true);
    // The stream opens before the checks (round 3, Nov 22); their answer is the last line.
    const lines = text.trim().split('\n');
    expect(JSON.parse(lines[0]!)).toMatchObject({ type: 'progress' });
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({
      type: 'done',
      status: kind === 'replay' ? 200 : kind === 'exhausted' ? 403 : 409,
      payload: kind === 'replay' ? { reply: 'Saved lesson' } : { error: kind },
    });
  }
  expect(getLLMCompletion).not.toHaveBeenCalled();
  expect(reserveAiRequest).not.toHaveBeenCalled();
});

test('a streamed turn answers before the checks finish (round 3, Nov 22: eight minutes of silence)', async () => {
  monthlyEnabled = true;
  let release: () => void = () => {};
  beginMonthlyOperation.mockClear();
  beginMonthlyOperation.mockImplementation(
    () => new Promise((resolve) => (release = () => resolve({ kind: 'exhausted' })))
  );
  const response = (await action({
    request: formRequest({ message: 'A slow check', requestId: 'slow-check', stream: '1' }),
  } as any)) as Response;
  const reader = response.body!.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  expect(JSON.parse(first.trim().split('\n')[0]!)).toMatchObject({ type: 'progress' });
  // The check is still waiting: the first line came before it.
  for (let i = 0; i < 400 && beginMonthlyOperation.mock.calls.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  expect(beginMonthlyOperation).toHaveBeenCalledTimes(1);
  release();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    rest += new TextDecoder().decode(value);
  }
  expect(JSON.parse(rest.trim().split('\n').at(-1)!)).toMatchObject({ type: 'done', status: 403 });
});
