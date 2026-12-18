import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { rubricKeys } from '~/domain/grading/rubric';

const prisma = {
  $transaction: mock(),
  user: { findUnique: mock() },
  submission: {
    findFirst: mock(),
    update: mock(),
  },
  assignment: { findUnique: mock() },
  assignmentType: {
    findUnique: mock(),
  },
  submissionGradingAssistantRun: {
    create: mock(),
  },
  submissionActivity: { create: mock() },
  setting: { findUnique: mock() },
};

const getLLMCompletion = mock();
const getGradingActor = mock();
const canManageGrades = mock();
const buildTeacherClassWhere = mock();
const buildGradeWriteSubjectWhere = mock();
const isGradingOwnDocument = mock();
const redirectWithToast = mock();

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/utils/getLLMCompletion', () => ({
  AgentType: {
    Assistant: 'assistant',
    User: 'user',
  },
  getLLMCompletion,
}));
mock.module('~/utils/grading-auth.server', () => ({
  getGradingActor,
  canManageGrades,
  buildTeacherClassWhere,
  buildGradeWriteSubjectWhere,
  isGradingOwnDocument,
}));
mock.module('~/utils/toast.server', () => ({
  redirectWithToast,
}));
const rateLimitModule = await import('~/utils/rate-limit.server');
mock.module('~/utils/rate-limit.server', () => ({
  ...rateLimitModule,
  enforceGradingLimits: mock(async () => ({ allowed: true })),
}));

const { LlmFallbackRetrySignal } =
  await import('~/utils/getLLMCompletion/llm-provider-errors.server');
const { action, getRubricEvaluationMaxTokens } = await import('./route');

test('expands the rubric response budget for category-heavy grading assistants', () => {
  expect(getRubricEvaluationMaxTokens(4)).toBe(1800);
  expect(getRubricEvaluationMaxTokens(5)).toBe(1800);
  expect(getRubricEvaluationMaxTokens(9)).toBe(2400);
  expect(getRubricEvaluationMaxTokens(20)).toBe(2400);
});

function buildRubricResponseJson(
  scoresByKey: Partial<Record<(typeof rubricKeys)[number], number>> = {}
) {
  return JSON.stringify({
    categories: rubricKeys.map((key) => ({
      key,
      score: scoresByKey[key] ?? 3,
      comment: `Comment for ${key}`,
    })),
    overallComment: 'Jordan, this draft has clear progress and focus.',
  });
}

function buildRubricCategoriesJson(
  scoresByKey: Partial<Record<(typeof rubricKeys)[number], number>> = {}
) {
  return JSON.stringify(
    rubricKeys.map((key) => ({
      key,
      score: scoresByKey[key] ?? 3,
      comment: `Comment for ${key}`,
    }))
  );
}

function buildOverallCommentJson() {
  return JSON.stringify({
    overallComment: 'Jordan, this draft has clear progress and focus.',
  });
}

const assignmentFixtures = new Map<string, {assignmentTypeId: string; rubricRevision: null}>();
function mockSubmission(overrides: Record<string, unknown> = {}) {
  const submission = {
    id: 'sub-1',
    text: 'Frozen AI essay text',
    html: '<p>Frozen AI essay text</p>',
    gradedAt: null,
    updatedAt: new Date('2026-08-20T10:00:00.000Z'),
    releasedAt: null,
    unsubmittedAt: null,
    score: null,
    feedback: null,
    rubricScores: null,
    overallScore: null,
    overallComment: null,
    numericPercentage: null,
    letterGrade: null,
    grammarIssues: null,
    document: {
      id: 'doc-1',
      membershipId: 'student-profile-1',
      assignmentTypeId: 'assignment-type-legacy',
      assignmentType: {
        id: 'assignment-type-legacy',
        kind: null,
        title: 'Critical Essay',
      },
      classAssignment: { class: { schoolId: 'school-1' } },
      membership: {
        organizationId: 'org-1',
        organization: { submissionActivityEnabled: false },
        classesAsStudent: [],
        user: { name: 'Jordan Student' },
      },
    },
    ...overrides,
  };
  const document = submission.document as any;
  if (document.assignment?.id) assignmentFixtures.set(document.assignment.id, {assignmentTypeId: document.assignmentTypeId, rubricRevision: null});
  return submission;
}

function mockAssignmentType(overrides: Record<string, unknown> = {}) {
  return {
    id: 'assignment-type-legacy',
    title: 'Critical Essay',
    kind: null,
    scoringScaleJson: null,
    rubricJson: null,
    gradingPromptConfigJson: null,
    gradingOutputSchemaJson: null,
    gradingCalibrationNotes: null,
    gradingAssistantVersion: 1,
    gradingAssistantSourceTemplateId: null,
    gradingAssistantSourceTemplateSlug: null,
    ...overrides,
  };
}

const dbqSnapshot = {
  schemaVersion: 1,
  libraryEntryId: 'apush-dbq-reconstruction',
  course: 'apush',
  essayType: 'dbq',
  prompt:
    'Evaluate the extent to which Reconstruction changed political rights for African Americans.',
  period: 'Period 5: 1844-1877',
  periodNumber: 5,
  reasoningSkill: 'Causation',
  sources: [
    {
      externalKey: 'doc-1',
      position: 1,
      title: 'Fourteenth Amendment',
      attribution: 'United States Constitution, 1868',
      body: 'All persons born or naturalized in the United States are citizens.',
      caption: null,
      mediaType: 'text',
      imageUrl: null,
      imageAlt: null,
      provenanceUrl: null,
    },
    {
      externalKey: 'doc-2',
      position: 2,
      title: 'Freedmen Petition',
      attribution: 'Petition from formerly enslaved people, 1865',
      body: 'We ask for land and protection of our rights.',
      caption: null,
      mediaType: 'text',
      imageUrl: null,
      imageAlt: null,
      provenanceUrl: null,
    },
  ],
  rubric: {
    rubricId: 'ap-history-dbq-2026',
    totalPoints: 7,
  },
  timing: {
    mode: 'timed',
    durationMinutes: 60,
  },
};

const leqSnapshot = {
  schemaVersion: 1,
  libraryEntryId: 'apush-leq-market-revolution',
  course: 'apush',
  essayType: 'leq',
  prompt:
    'Evaluate the extent to which the Market Revolution changed American society.',
  period: 'Period 4: 1800-1848',
  periodNumber: 4,
  reasoningSkill: 'Continuity and Change',
  sources: [],
  rubric: {
    rubricId: 'ap-history-leq-2026',
    totalPoints: 6,
  },
  timing: {
    mode: 'timed',
    durationMinutes: 40,
  },
};

describe('api.domain.grade-essay-ai', () => {
  beforeEach(() => {
    prisma.submission.findFirst.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.submission.update.mockReset();
    prisma.assignmentType.findUnique.mockReset();
    // These are legacy assignments without a published rubric revision pin.
    assignmentFixtures.clear();
    prisma.assignment.findUnique.mockReset().mockImplementation(async ({where}: any) => assignmentFixtures.get(where.id) ?? null);
    prisma.submissionGradingAssistantRun.create.mockReset();
    prisma.submissionActivity.create.mockReset();
    prisma.$transaction.mockReset();
    getLLMCompletion.mockReset();
    getGradingActor.mockReset();
    canManageGrades.mockReset();
    buildTeacherClassWhere.mockReset();
    buildGradeWriteSubjectWhere.mockReset().mockReturnValue({});
    isGradingOwnDocument.mockReset();
    redirectWithToast.mockReset();

    getGradingActor.mockResolvedValue({
      membershipId: 'teacher-1',
      organizationId: 'org-1',
      teacherProfileId: 'teacher-1',
      isTeacher: true,
      isAdmin: false,
    });
    canManageGrades.mockReturnValue(true);
    buildTeacherClassWhere.mockReturnValue({});
    isGradingOwnDocument.mockImplementation(
      (actorId: string, docProfileId: string) => actorId === docProfileId
    );
    redirectWithToast.mockResolvedValue(new Response(null, { status: 302 }));
    prisma.submission.update.mockResolvedValue({ id: 'sub-1' });
    prisma.user.findUnique.mockResolvedValue({
      name: 'Teacher One',
      email: 'teacher@example.test',
    });
    prisma.assignmentType.findUnique.mockResolvedValue(mockAssignmentType());
    prisma.submissionGradingAssistantRun.create.mockResolvedValue({
      id: 'ga-run-1',
    });
    prisma.$transaction.mockImplementation(async (callback: any) =>
      callback(prisma)
    );

    getLLMCompletion
      .mockResolvedValueOnce(buildRubricResponseJson())
      .mockResolvedValueOnce(
        JSON.stringify({
          issues: [
            {
              excerpt: 'Frozen',
              kind: 'error',
              message: 'This phrase needs a stronger verb choice.',
            },
          ],
        })
      );
  });

  test.each([
    { isAdmin: false, sameMembership: true },
    { isAdmin: true, sameMembership: true },
    { isAdmin: true, sameMembership: false },
  ])('refuses AI grading for a group owner before generating private output: %j', async ({ isAdmin, sameMembership }) => {
    getGradingActor.mockResolvedValue({ membershipId: 'teacher-1', userId: 'owner-user', organizationId: 'org-1', isTeacher: true, isAdmin });
    const submission = mockSubmission() as any;
    submission.document.group = { label: 'Group', members: [{ membershipId: sameMembership ? 'teacher-1' : 'other-org-membership', membership: { userId: 'owner-user' } }] };
    prisma.submission.findFirst.mockResolvedValue(submission);
    const form = new FormData(); form.set('submissionId', 'sub-1');
    const result = await action({ request: new Request('https://example.test/api/domain/grade-essay-ai', { method: 'POST', body: form }) } as any) as any;
    expect(result.init?.status ?? result.status).toBe(403);
    expect(result.data).not.toHaveProperty('teacherNote');
    expect(getLLMCompletion).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  test('returns AI suggestions and persists to submission', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-1' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-1');

    const request = new Request(
      'https://example.com/api/domain/grade-essay-ai',
      {
        method: 'POST',
        body: form,
      }
    );

    const response = await action({ request } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(payload.success).toBe(true);
    expect(payload.message).toBe('Grading Assistant suggestions generated.');
    expect(payload.overallComment).toBe(
      'Jordan, this draft has clear progress and focus.'
    );
    expect(Object.keys(payload.rubricScores ?? {})).toEqual(rubricKeys);
    expect(
      (payload.rubricConfig as { source?: string } | undefined)?.source
    ).toBe('thesis-default');
    expect(prisma.submission.update).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.submissionActivity.create).toHaveBeenCalledTimes(1);
    expect(prisma.submissionActivity.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        submissionId: 'sub-1',
        organizationId: 'org-1',
        actorMembershipId: 'teacher-1',
        eventType: 'submission.grading_assistant_updated',
        occurredAfterRelease: false,
        metadata: expect.objectContaining({
          gradingAssistantRunId: 'ga-run-1',
          model: expect.any(String),
          gradingConfigSource: 'thesis-default',
          gradingConfigVersion: 1,
        }),
      })
    );
    expect(prisma.assignmentType.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'assignment-type-legacy' },
      })
    );
    expect(
      prisma.submission.update.mock.calls[0]?.[0].data.aiMeta
    ).toMatchObject({
      gradingConfigSource: 'thesis-default',
      assignmentTypeRubricSource: 'thesis-default',
      assignmentTypeGradingVersion: 1,
      assignmentTypeGradingLabel: 'Thesis-driven essay grading assistant',
      gradingAssistantStrictnessLevel: 'beginner',
      assignmentTypeId: 'assignment-type-legacy',
      assignmentTypeKind: null,
      rubricCategoryKeys: rubricKeys,
      documentContext: {
        documentSource: 'submission-snapshot',
        documentId: 'doc-1',
        submissionId: 'sub-1',
        documentTextLength: 20,
        documentTextSha256:
          '073d1a79b60fbc3caaccdb440a9c17a1e12c9360f209e321e3b0bada66abb5d9',
      },
    });
    expect(
      prisma.submissionGradingAssistantRun.create.mock.calls[0]?.[0].data
    ).toMatchObject({
      submissionId: 'sub-1',
      assignmentTypeId: 'assignment-type-legacy',
      assignmentTypeGradingVersion: 1,
      source: 'thesis-default',
      status: 'succeeded',
      assignmentTypePromptConfigSnapshot: expect.objectContaining({
        gradingInstructions: expect.stringContaining(
          'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS'
        ),
      }),
      metadata: {
        assignmentTypeGradingLabel: 'Thesis-driven essay grading assistant',
        assignmentTypeRubricSource: 'thesis-default',
        gradingAssistantStrictnessLevel: 'beginner',
        rubricCategoryKeys: rubricKeys,
        documentContext: {
          documentSource: 'submission-snapshot',
          documentId: 'doc-1',
          submissionId: 'sub-1',
          documentTextLength: 20,
          documentTextSha256:
            '073d1a79b60fbc3caaccdb440a9c17a1e12c9360f209e321e3b0bada66abb5d9',
        },
      },
    });

    expect(getLLMCompletion.mock.calls[0]?.[0].metadata).toMatchObject({
      feature: 'grading',
      kind: 'rubric-evaluation',
      gradingConfigSource: 'thesis-default',
      assignmentTypeRubricSource: 'thesis-default',
      assignmentTypeGradingVersion: 1,
      assignmentTypeId: 'assignment-type-legacy',
      rubricCategoryKeys: rubricKeys,
      documentSource: 'submission-snapshot',
      documentId: 'doc-1',
      submissionId: 'sub-1',
      documentTextLength: 20,
      documentTextSha256:
        '073d1a79b60fbc3caaccdb440a9c17a1e12c9360f209e321e3b0bada66abb5d9',
    });
    expect(getLLMCompletion.mock.calls[1]?.[0].metadata).toMatchObject({
      feature: 'grading',
      kind: 'grammar-issues',
      assignmentTypeRubricSource: 'thesis-default',
      assignmentTypeGradingVersion: 1,
      assignmentTypeId: 'assignment-type-legacy',
      rubricCategoryKeys: rubricKeys,
      documentSource: 'submission-snapshot',
      documentId: 'doc-1',
      submissionId: 'sub-1',
      documentTextLength: 20,
      documentTextSha256:
        '073d1a79b60fbc3caaccdb440a9c17a1e12c9360f209e321e3b0bada66abb5d9',
    });
  });

  test('fails closed when required grading-assistant activity recording is unavailable', async () => {
    const previous = process.env.SUBMISSION_ACTIVITY_WRITES_ENABLED;
    process.env.SUBMISSION_ACTIVITY_WRITES_ENABLED = 'false';
    prisma.submission.findFirst.mockResolvedValue(mockSubmission());
    const form = new FormData();
    form.append('submissionId', 'sub-1');

    try {
      await expect(
        action({
          request: new Request(
            'https://example.com/api/domain/grade-essay-ai',
            { method: 'POST', body: form }
          ),
        } as any)
      ).rejects.toThrow(
        'Submission activity recording is temporarily unavailable'
      );
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.submission.update).toHaveBeenCalledTimes(1);
      expect(prisma.submissionGradingAssistantRun.create).toHaveBeenCalledTimes(
        1
      );
      expect(prisma.submissionActivity.create).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env.SUBMISSION_ACTIVITY_WRITES_ENABLED;
      } else {
        process.env.SUBMISSION_ACTIVITY_WRITES_ENABLED = previous;
      }
    }
  });

  test('never stores a cross-tenant admin membership as AI grader attribution', async () => {
    getGradingActor.mockResolvedValue({
      userId: 'admin-user',
      membershipId: 'admin-membership',
      organizationId: 'admin-org',
      teacherProfileId: null,
      isTeacher: false,
      isAdmin: true,
    });
    const base = mockSubmission();
    prisma.submission.findFirst.mockResolvedValue({
      ...base,
      document: {
        ...(base.document as Record<string, unknown>),
        membership: {
          ...(base.document.membership as Record<string, unknown>),
          userId: 'student-user',
          organizationId: 'org-1',
        },
      },
    });

    const form = new FormData();
    form.append('submissionId', 'sub-1');
    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect((response as { data: { success: boolean } }).data.success).toBe(
      true
    );
    expect(prisma.submission.update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ gradedByMembershipId: null })
    );
    expect(prisma.submissionActivity.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        organizationId: 'org-1',
        actorMembershipId: null,
      })
    );
  });

  test('returns 409 and rolls back activity when a general AI grade is stale', async () => {
    prisma.submission.findFirst.mockResolvedValue(mockSubmission());
    prisma.submission.update.mockRejectedValue({ code: 'P2025' });

    const form = new FormData();
    form.append('submissionId', 'sub-1');
    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect((response as { init?: { status?: number } }).init?.status).toBe(409);
    expect(prisma.submissionGradingAssistantRun.create).not.toHaveBeenCalled();
    expect(prisma.submissionActivity.create).not.toHaveBeenCalled();
  });

  test('records every persisted assistant run even when its grade values are unchanged', async () => {
    const category = {
      key: 'daily_habit',
      label: 'Daily Habit',
      description: 'Did the student write today?',
      weight: 1,
      grammarHighlighting: false,
    };
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        rubricJson: { categories: [category] },
        gradingPromptConfigJson: {
          gradingInstructions: 'Grade against this rubric.',
        },
      })
    );
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        categories: [
          {
            key: 'daily_habit',
            score: 3,
            comment: 'Comment for daily_habit',
          },
        ],
        overallComment: 'Jordan, this draft has clear progress.',
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        gradedAt: new Date('2026-08-19T10:00:00.000Z'),
        rubricScores: {
          daily_habit: {
            score: 3,
            comment: 'Comment for daily_habit',
            isAi: true,
          },
        },
        overallScore: 3,
        overallComment: 'Jordan, this draft has clear progress.',
        numericPercentage: 79,
        letterGrade: 'C',
        score: '79% (C)',
        grammarIssues: { version: 1, issues: [] },
        document: {
          ...mockSubmission().document,
          assignment: {
            id: 'assignment-daily-habit-unchanged',
            gradingAssistantStrictnessLevel: 'intermediate',
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-1');
    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect((response as { data: { success: boolean } }).data.success).toBe(
      true
    );
    expect(prisma.submissionGradingAssistantRun.create).toHaveBeenCalledTimes(
      1
    );
    expect(prisma.submissionActivity.create).toHaveBeenCalledTimes(1);
    expect(prisma.submissionActivity.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        eventType: 'submission.grading_assistant_updated',
        changes: {},
        metadata: expect.objectContaining({
          gradingAssistantRunId: 'ga-run-1',
        }),
      })
    );
  });

  test('starts the grading deadline before request preflight work', async () => {
    const originalTimeout = AbortSignal.timeout;
    const timeout = mock((milliseconds: number) =>
      originalTimeout.call(AbortSignal, milliseconds)
    );
    Object.defineProperty(AbortSignal, 'timeout', {
      configurable: true,
      value: timeout,
    });
    getGradingActor.mockImplementationOnce(async () => {
      expect(timeout).toHaveBeenCalledWith(100_000);
      return {
        membershipId: 'teacher-1',
        teacherProfileId: 'teacher-1',
        isTeacher: true,
        isAdmin: false,
      };
    });
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-action-deadline' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-action-deadline');

    try {
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      expect((response as { data: { success: boolean } }).data.success).toBe(
        true
      );
    } finally {
      Object.defineProperty(AbortSignal, 'timeout', {
        configurable: true,
        value: originalTimeout,
      });
    }
  });

  test('returns a retry signal without persisting when fallback retry is requested', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockImplementationOnce(() => {
      throw new LlmFallbackRetrySignal({
        reason: 'status:529',
        retryableStatus: 529,
        fallbackModel: 'gpt-4o-mini',
      });
    });
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-retry' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-retry');

    const response = (await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any)) as {
      init?: { status?: number };
      data: Record<string, unknown>;
    };

    expect(response.init?.status).toBe(202);
    expect(response.data.retrying).toBe(true);
    expect(prisma.submission.update).not.toHaveBeenCalled();
    expect(prisma.submissionGradingAssistantRun.create).not.toHaveBeenCalled();
  });

  test('forces fallback model on retry requests', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-fallback' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-fallback');
    form.append('llmRetry', 'fallback');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect(getLLMCompletion).toHaveBeenCalled();
    for (const call of getLLMCompletion.mock.calls) {
      expect(call[0]).toMatchObject({
        forceFallback: true,
        signalFallbackRetry: false,
      });
    }
  });

  test('uses one abort signal for every grading model call', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-deadline-signal' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-deadline-signal');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const signals = getLLMCompletion.mock.calls.map((call) => call[0]?.signal);
    expect(signals.length).toBeGreaterThan(1);
    expect(signals.every((signal) => signal instanceof AbortSignal)).toBe(true);
    expect(new Set(signals).size).toBe(1);
  });

  test('returns structured JSON without persisting when grading times out', async () => {
    getLLMCompletion.mockReset();
    const expiredSignal = AbortSignal.timeout(0);
    await new Promise((resolve) => setTimeout(resolve, 1));
    getLLMCompletion.mockRejectedValueOnce(expiredSignal.reason);
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-deadline-exceeded' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-deadline-exceeded');

    const response = (await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any)) as {
      init?: { status?: number };
      data: Record<string, unknown>;
    };

    expect(response.init?.status).toBe(504);
    expect(response.data).toEqual({
      success: false,
      code: 'GRADING_REQUEST_TIMEOUT',
      message: 'Grading took too long. Please try again.',
    });
    expect(prisma.submission.update).not.toHaveBeenCalled();
    expect(prisma.submissionGradingAssistantRun.create).not.toHaveBeenCalled();
  });

  test('filters submission access through assignment class relation', async () => {
    buildTeacherClassWhere.mockReturnValue({
      assignment: {
        class: {
          teachers: { some: { id: 'teacher-profile-1' } },
        },
      },
    });
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-1' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-1');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect(prisma.submission.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          document: {
            is: {
              deletedAt: null,
              assignment: {
                class: {
                  teachers: { some: { id: 'teacher-profile-1' } },
                },
              },
            },
          },
        }),
      })
    );
  });

  test('uses the updated rubric instructions in the grading prompt', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-2' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-2');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const firstCallArgs = getLLMCompletion.mock.calls[0]?.[0];
    const prompt = firstCallArgs?.messages?.[0]?.content;

    expect(prompt).toContain('Philosophy Note');
    expect(prompt).toContain('Technical perfection without compelling content');
    expect(prompt).toContain('Thesis/Content (25%)');
    expect(prompt).toContain('Organization/Structure (25%)');
    expect(prompt).toContain('Evidence/Support (20%)');
    expect(prompt).toContain('Voice/Style (20%)');
    expect(prompt).toContain('Grammar/Syntax/Formatting (10%)');
    expect(prompt).toContain(
      'To calculate final grade, multiply each category score by its weight and sum the results.'
    );
  });

  test('includes the assignment prompt in the legacy-split/preset grading prompt, before the essay text', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-prompt-1',
        document: {
          id: 'doc-prompt-1',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Critical Essay',
          },
          assignment: {
            id: 'assignment-1',
            gradingAssistantStrictnessLevel: 'intermediate',
            prompt:
              'Write a thesis-driven essay analyzing the theme of ambition in Macbeth.',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-prompt-1');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const prompt = getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;

    expect(prompt).toContain(
      'Write a thesis-driven essay analyzing the theme of ambition in Macbeth.'
    );
    const promptIndex = prompt.indexOf('Assignment prompt:');
    const essayIndex = prompt.indexOf('Essay:');
    expect(promptIndex).toBeGreaterThan(-1);
    expect(essayIndex).toBeGreaterThan(-1);
    expect(promptIndex).toBeLessThan(essayIndex);
  });

  test('pins the exact composed user prompt shape for the legacy-split/preset branch', async () => {
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        gradingPromptConfigJson: {
          instructionsPreset: 'legacy_thesis_driven_essay',
        },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-prompt-pin',
        document: {
          id: 'doc-prompt-pin',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Critical Essay',
          },
          assignment: {
            id: 'assignment-pin',
            gradingAssistantStrictnessLevel: 'intermediate',
            prompt: 'Analyze the theme of ambition in Macbeth.',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-prompt-pin');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const prompt = getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;

    // Locks the section order so a future edit can't silently drop or
    // reorder the assignment prompt relative to the essay text.
    const rubricInstructionsIndex = prompt.indexOf('Rubric Instructions:');
    const assignmentPromptIndex = prompt.indexOf('Assignment prompt:');
    const essayIndex = prompt.indexOf('Essay:');

    expect(prompt.startsWith('Student first name: Jordan')).toBe(true);
    expect(rubricInstructionsIndex).toBeGreaterThan(-1);
    expect(assignmentPromptIndex).toBeGreaterThan(rubricInstructionsIndex);
    expect(essayIndex).toBeGreaterThan(assignmentPromptIndex);
    expect(prompt.slice(assignmentPromptIndex, essayIndex).trim()).toBe(
      'Assignment prompt: Analyze the theme of ambition in Macbeth.'
    );
    expect(prompt.slice(essayIndex)).toBe('Essay:\nFrozen AI essay text');
  });

  test('pins the unified thesis-default user prompt shape', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-prompt-unified-default',
        document: {
          id: 'doc-prompt-unified-default',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Critical Essay',
          },
          assignment: {
            id: 'assignment-unified-pin',
            gradingAssistantStrictnessLevel: 'intermediate',
            prompt: 'Analyze the theme of ambition in Macbeth.',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-prompt-unified-default');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const prompt = getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;
    const gradingInstructionsIndex = prompt.indexOf('Grading instructions:');
    const assignmentPromptIndex = prompt.indexOf('Assignment prompt:');
    const essayIndex = prompt.indexOf('Essay:');

    expect(prompt.startsWith('Student first name: Jordan')).toBe(true);
    expect(gradingInstructionsIndex).toBeGreaterThan(-1);
    expect(prompt).toContain('UNIVERSAL GRADING ASSISTANT INSTRUCTIONS');
    expect(assignmentPromptIndex).toBeGreaterThan(gradingInstructionsIndex);
    expect(essayIndex).toBeGreaterThan(assignmentPromptIndex);
  });

  test('includes the assignment prompt in the unified grading prompt, before the essay text', async () => {
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        gradingPromptConfigJson: {
          gradingInstructions: 'Grade against this rubric.',
        },
        rubricJson: {
          categories: [
            {
              key: 'claim',
              label: 'Claim',
              description: 'A clear defensible claim.',
              weight: 1,
            },
          ],
        },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-prompt-2',
        document: {
          id: 'doc-prompt-2',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Critical Essay',
          },
          assignment: {
            id: 'assignment-2',
            gradingAssistantStrictnessLevel: 'intermediate',
            prompt: 'Compare and contrast two poems from the unit.',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-prompt-2');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const prompt = getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;

    expect(prompt).toContain('Compare and contrast two poems from the unit.');
    const promptIndex = prompt.indexOf('Assignment prompt:');
    const essayIndex = prompt.indexOf('Essay:');
    expect(promptIndex).toBeGreaterThan(-1);
    expect(essayIndex).toBeGreaterThan(-1);
    expect(promptIndex).toBeLessThan(essayIndex);
  });

  test('says explicitly when the assignment has no prompt, instead of an empty section', async () => {
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-prompt-3',
        document: {
          id: 'doc-prompt-3',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Critical Essay',
          },
          assignment: {
            id: 'assignment-3',
            gradingAssistantStrictnessLevel: 'intermediate',
            prompt: '',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-prompt-3');

    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const prompt = getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;

    expect(prompt).toContain(
      'Assignment prompt: No assignment prompt was provided.'
    );
  });

  test('uses assignment-type-owned ACT Writing grading config and records snapshots', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion
      .mockResolvedValueOnce(
        JSON.stringify({
          categories: [
            {
              key: 'ideas_and_analysis',
              score: 5,
              comment: 'Clear perspective with relevant analysis.',
            },
            {
              key: 'development_and_support',
              score: 5,
              comment: 'Examples support the main claim.',
            },
            {
              key: 'organization',
              score: 5,
              comment: 'The response is logically sequenced.',
            },
            {
              key: 'language_use_and_conventions',
              score: 5,
              comment: 'Language choices are clear.',
            },
          ],
          overallComment:
            'Jordan, this ACT response is clear and consistently developed.',
        })
      )
      .mockResolvedValueOnce(JSON.stringify({ issues: [] }));
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'assignment-type-act',
        title: 'ACT Writing',
        kind: 'act_writing',
        scoringScaleJson: {
          type: 'act_writing_2_12',
          minScore: 1,
          maxScore: 6,
        },
        rubricJson: {
          categories: [
            {
              key: 'ideas_and_analysis',
              label: 'Ideas and Analysis',
              description:
                'Generate productive ideas and analyze perspectives.',
              weight: 0.25,
            },
            {
              key: 'development_and_support',
              label: 'Development and Support',
              description: 'Develop claims with reasoning and examples.',
              weight: 0.25,
            },
            {
              key: 'organization',
              label: 'Organization',
              description: 'Organize the response purposefully.',
              weight: 0.25,
            },
            {
              key: 'language_use_and_conventions',
              label: 'Language Use and Conventions',
              description: 'Use language and conventions to support clarity.',
              weight: 0.25,
            },
          ],
        },
        gradingPromptConfigJson: {
          systemInstructions:
            'Grade this as ACT Writing with four rubric domains and no thesis-driven essay categories.',
          scoreInstructions: 'Scores must be integers 1-6 for each ACT domain.',
        },
        gradingOutputSchemaJson: { schemaVersion: 1 },
        gradingCalibrationNotes: 'Pilot ACT template.',
        gradingAssistantVersion: 3,
        gradingAssistantSourceTemplateId: 'template-act',
        gradingAssistantSourceTemplateSlug: 'act-writing-four-domain',
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-act',
        document: {
          id: 'doc-act',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-act',
          assignmentType: {
            id: 'assignment-type-act',
            kind: 'act_writing',
            title: 'Renamed ACT demo title',
          },
          assignment: {
            id: 'assignment-act',
            gradingAssistantStrictnessLevel: 'advanced',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-act');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;
    const firstCallArgs = getLLMCompletion.mock.calls[0]?.[0];
    const prompt = firstCallArgs?.messages?.[0]?.content;
    const updateCall = prisma.submission.update.mock.calls[0]?.[0];
    const runCall =
      prisma.submissionGradingAssistantRun.create.mock.calls[0]?.[0];

    expect(payload.success).toBe(true);
    expect(prompt).toContain('ACT Writing');
    expect(prompt).toContain('Assignment type grading config: ACT Writing');
    expect(prompt).not.toContain('Grading assistant template:');
    // ACT grades at one standard level whatever the assignment says (Dec 10, 2026).
    expect(prompt).toContain('Grading assistant strictness: Intermediate');
    expect(prompt).toContain('Ideas and Analysis (25%)');
    expect(prompt).not.toContain('Thesis/Content');
    expect(
      (payload.rubricConfig as { source?: string } | undefined)?.source
    ).toBe('assignment-type');
    expect(Object.keys(payload.rubricScores ?? {})).toEqual([
      'ideas_and_analysis',
      'development_and_support',
      'organization',
      'language_use_and_conventions',
    ]);
    expect(payload.overallScore).toBe(10);
    expect(payload.score).toBe('10/12');
    expect(updateCall.data.aiMeta).toMatchObject({
      gradingConfigSource: 'assignment-type',
      assignmentTypeRubricSource: 'assignment-type',
      assignmentTypeGradingVersion: 3,
      assignmentTypeGradingLabel: 'ACT Writing',
      assignmentTypeSourceTemplateId: 'template-act',
      assignmentTypeSourceTemplateSlug: 'act-writing-four-domain',
      gradingAssistantStrictnessLevel: 'intermediate',
      rubricCategoryKeys: [
        'ideas_and_analysis',
        'development_and_support',
        'organization',
        'language_use_and_conventions',
      ],
    });
    expect(runCall.data).toMatchObject({
      submissionId: 'sub-act',
      assignmentTypeId: 'assignment-type-act',
      assignmentTypeGradingVersion: 3,
      source: 'assignment-type',
      status: 'succeeded',
      assignmentTypePromptConfigSnapshot: {
        systemInstructions:
          'Grade this as ACT Writing with four rubric domains and no thesis-driven essay categories.',
        scoreInstructions: 'Scores must be integers 1-6 for each ACT domain.',
      },
    });
    expect(runCall.data.assignmentTypeRubricSnapshot.categories).toHaveLength(
      4
    );
    expect(runCall.data.metadata).toMatchObject({
      assignmentTypeGradingLabel: 'ACT Writing',
      assignmentTypeRubricSource: 'assignment-type',
      assignmentTypeSourceTemplateSlug: 'act-writing-four-domain',
      gradingAssistantStrictnessLevel: 'intermediate',
      assignmentId: 'assignment-act',
      rubricCategoryKeys: [
        'ideas_and_analysis',
        'development_and_support',
        'organization',
        'language_use_and_conventions',
      ],
    });
    expect(firstCallArgs?.metadata).toMatchObject({
      assignmentTypeRubricSource: 'assignment-type',
      assignmentTypeGradingVersion: 3,
      assignmentTypeId: 'assignment-type-act',
      rubricCategoryKeys: [
        'ideas_and_analysis',
        'development_and_support',
        'organization',
        'language_use_and_conventions',
      ],
    });
  });

  test('adjusts only the overall grade number for each strictness level', async () => {
    const cases = [
      { level: 'beginner', expectedPercentage: 84 },
      { level: 'intermediate', expectedPercentage: 79 },
      { level: 'advanced', expectedPercentage: 74 },
    ] as const;

    for (const strictnessCase of cases) {
      getLLMCompletion.mockReset();
      prisma.submission.findFirst.mockReset();
      prisma.submission.update.mockReset();
      prisma.submissionGradingAssistantRun.create.mockReset();
      prisma.assignmentType.findUnique.mockResolvedValue(mockAssignmentType());
      prisma.submission.update.mockResolvedValue({
        id: `sub-${strictnessCase.level}`,
      });
      prisma.submissionGradingAssistantRun.create.mockResolvedValue({
        id: `ga-run-${strictnessCase.level}`,
      });
      getLLMCompletion
        .mockResolvedValueOnce(buildRubricResponseJson())
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));
      prisma.submission.findFirst.mockResolvedValue(
        mockSubmission({
          id: `sub-${strictnessCase.level}`,
          document: {
            id: `doc-${strictnessCase.level}`,
            membershipId: 'student-profile-1',
            assignmentTypeId: 'assignment-type-legacy',
            assignmentType: {
              id: 'assignment-type-legacy',
              kind: null,
              title: 'Critical Essay',
            },
            assignment: {
              id: `assignment-${strictnessCase.level}`,
              gradingAssistantStrictnessLevel: strictnessCase.level,
            },
            classAssignment: { class: { schoolId: 'school-1' } },
            membership: {
              classesAsStudent: [],
              user: { name: 'Jordan Student' },
            },
          },
        })
      );

      const form = new FormData();
      form.append('submissionId', `sub-${strictnessCase.level}`);

      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      const payload = (response as { data: Record<string, unknown> }).data;
      const prompt =
        getLLMCompletion.mock.calls[0]?.[0]?.messages?.[0]?.content;
      const updateCall = prisma.submission.update.mock.calls[0]?.[0];
      const runCall =
        prisma.submissionGradingAssistantRun.create.mock.calls[0]?.[0];

      expect(payload.success).toBe(true);
      expect(prompt).toContain(`Grading assistant strictness: ${strictnessCase.level[0].toUpperCase()}${strictnessCase.level.slice(1)}`);
      expect(payload.numericPercentage).toBe(strictnessCase.expectedPercentage);
      expect(updateCall.data.numericPercentage).toBe(
        strictnessCase.expectedPercentage
      );
      expect(updateCall.data.aiMeta).toMatchObject({
        gradingAssistantStrictnessLevel: strictnessCase.level,
      });
      expect(runCall.data.metadata).toMatchObject({
        assignmentId: `assignment-${strictnessCase.level}`,
        gradingAssistantStrictnessLevel: strictnessCase.level,
      });
    }
  });

  test('returns numeric percentage using the updated category weights', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion
      .mockResolvedValueOnce(
        buildRubricResponseJson({
          thesis_and_content: 5,
          organization_and_structure: 1,
          evidence_and_support: 5,
          voice_and_style: 1,
          grammar_and_mechanics: 1,
        })
      )
      .mockResolvedValueOnce(
        JSON.stringify({
          issues: [
            {
              excerpt: 'Frozen',
              kind: 'error',
              message: 'This phrase needs a stronger verb choice.',
            },
          ],
        })
      );

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-3' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-3');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(payload.numericPercentage).toBe(82);
    expect(payload.letterGrade).toBe('B');
    expect(payload.score).toBe('82% (B)');
  });

  test('grades AP History DBQ submissions with AP rubric points and skips grammar pass', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        rubricVersion: 'ap-history-dbq-2026',
        points: {
          thesis: {
            earned: true,
            comment: 'The thesis makes a historically defensible claim.',
          },
          contextualization: {
            earned: true,
            comment:
              'The essay places Reconstruction in the Civil War context.',
          },
          document_use_describes: {
            earned: true,
            comment:
              'The essay accurately describes evidence from the documents.',
          },
          document_use_supports_argument: {
            earned: false,
            comment:
              'The documents are not yet tied consistently to the argument.',
          },
          outside_evidence: {
            earned: true,
            comment: 'The essay uses the Freedmen Bureau as outside evidence.',
          },
          sourcing: {
            earned: false,
            comment:
              'The essay needs clearer sourcing of document perspective.',
          },
          complexity: {
            earned: false,
            comment: 'The essay does not yet develop a complex argument.',
          },
        },
        overallComment:
          'Jordan, your DBQ establishes a defensible line of reasoning and should connect document evidence more directly to the argument.',
      })
    );

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'ap-sub-1',
        text: 'Reconstruction changed political rights through amendments and federal enforcement.',
        document: {
          id: 'ap-doc-1',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'ap-history-type',
          assignmentType: {
            id: 'ap-history-type',
            kind: null,
            title: 'AP History Essay',
          },
          assignment: {
            apHistorySnapshot: dbqSnapshot,
            class: { schoolId: 'school-1' },
          },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'ap-history-type',
        title: 'AP History Essay',
        gradingPromptConfigJson: {
          gradingInstructionsOverride:
            'Prioritize accurate sourcing before awarding the complexity point.',
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'ap-sub-1');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(getLLMCompletion).toHaveBeenCalledTimes(1);
    const firstCallArgs = getLLMCompletion.mock.calls[0]?.[0];
    const system = firstCallArgs?.system;
    const prompt = firstCallArgs?.messages?.[0]?.content;
    expect(system).toContain('Return ONLY valid JSON with the schema');
    expect(system).toContain('"rubricVersion": "ap-history-dbq-2026"');
    expect(prompt).toContain('AP U.S. History DBQ');
    expect(prompt).toContain(dbqSnapshot.prompt);
    expect(prompt).toContain('Period: Period 5: 1844-1877 (Period 5)');
    expect(prompt).toContain('Reasoning skill: Causation');
    expect(prompt).toContain('Rubric: ap-history-dbq-2026');
    expect(prompt).toContain('Total points: 7');
    expect(prompt).toContain('Grading instructions:');
    expect(prompt).toContain(
      'Prioritize accurate sourcing before awarding the complexity point.'
    );
    expect(prompt).toContain('Document 1: Fourteenth Amendment');
    expect(prompt).toContain(
      'Body: All persons born or naturalized in the United States are citizens.'
    );
    expect(prompt).toContain(
      'Reconstruction changed political rights through amendments and federal enforcement.'
    );
    expect(firstCallArgs?.metadata).toMatchObject({
      feature: 'grading',
      kind: 'ap-history-rubric',
      rubricId: 'ap-history-dbq-2026',
      essayType: 'dbq',
      assignmentTypeId: 'ap-history-type',
      assignmentTypeRubricSource: 'ap-history-snapshot',
      rubricCategoryKeys: [
        'thesis',
        'contextualization',
        'document_use_describes',
        'document_use_supports_argument',
        'outside_evidence',
        'sourcing',
        'complexity',
      ],
      documentSource: 'submission-snapshot',
      documentId: 'ap-doc-1',
      submissionId: 'ap-sub-1',
      documentTextLength: 83,
      documentTextSha256:
        '624d299a9fafbd01f2c77254380a20dfe4bf111c70eb9044456083878e6c0181',
    });

    expect(prisma.submission.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          document: expect.objectContaining({
            select: expect.objectContaining({
              assignment: {
                select: expect.objectContaining({
                  apHistorySnapshot: true,
                }),
              },
            }),
          }),
        }),
      })
    );

    expect(payload.success).toBe(true);
    expect(payload.grammarIssues).toBeNull();
    expect(payload.rubricScores).toEqual({
      schemaVersion: 1,
      rubricId: 'ap-history-dbq-2026',
      totalPoints: 7,
      earnedPoints: 4,
      points: {
        thesis: {
          earned: true,
          comment: 'The thesis makes a historically defensible claim.',
        },
        contextualization: {
          earned: true,
          comment: 'The essay places Reconstruction in the Civil War context.',
        },
        document_use_describes: {
          earned: true,
          comment:
            'The essay accurately describes evidence from the documents.',
        },
        document_use_supports_argument: {
          earned: false,
          comment:
            'The documents are not yet tied consistently to the argument.',
        },
        outside_evidence: {
          earned: true,
          comment: 'The essay uses the Freedmen Bureau as outside evidence.',
        },
        sourcing: {
          earned: false,
          comment: 'The essay needs clearer sourcing of document perspective.',
        },
        complexity: {
          earned: false,
          comment: 'The essay does not yet develop a complex argument.',
        },
      },
    });
    const updateData = prisma.submission.update.mock.calls[0]?.[0]?.data;
    expect(updateData).toEqual(
      expect.objectContaining({
        rubricScores: payload.rubricScores,
        aiMeta: expect.objectContaining({
          rubricMode: 'ap_history',
          documentContext: {
            documentSource: 'submission-snapshot',
            documentId: 'ap-doc-1',
            submissionId: 'ap-sub-1',
            documentTextLength: 83,
            documentTextSha256:
              '624d299a9fafbd01f2c77254380a20dfe4bf111c70eb9044456083878e6c0181',
          },
        }),
      })
    );
    expect(Object.hasOwn(updateData, 'grammarIssues')).toBe(false);
  });

  test('records an AP History assistant rerun when identical grade values still persist', async () => {
    const modelOutput = JSON.stringify({
      rubricVersion: 'ap-history-dbq-2026',
      points: {
        thesis: { earned: true, comment: 'Defensible thesis.' },
        contextualization: { earned: false, comment: 'Needs context.' },
        document_use_describes: {
          earned: false,
          comment: 'Needs document description.',
        },
        document_use_supports_argument: {
          earned: false,
          comment: 'Needs document support.',
        },
        outside_evidence: { earned: false, comment: 'Needs evidence.' },
        sourcing: { earned: false, comment: 'Needs sourcing.' },
        complexity: { earned: false, comment: 'Needs complexity.' },
      },
      overallComment: 'Jordan, keep developing the AP History response.',
    });
    const apDocument = {
      id: 'ap-repeat-doc',
      membershipId: 'student-profile-1',
      assignmentTypeId: 'ap-history-type',
      assignmentType: {
        id: 'ap-history-type',
        kind: null,
        title: 'AP History Essay',
      },
      assignment: {
        apHistorySnapshot: dbqSnapshot,
        class: { schoolId: 'school-1' },
      },
      membership: {
        organizationId: 'org-1',
        organization: { submissionActivityEnabled: true },
        classesAsStudent: [],
        user: { name: 'Jordan Student' },
      },
    };

    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(modelOutput);
    prisma.submission.findFirst.mockResolvedValueOnce(
      mockSubmission({
        id: 'ap-repeat-sub',
        text: 'A repeated AP response.',
        document: apDocument,
      })
    );
    const form = new FormData();
    form.append('submissionId', 'ap-repeat-sub');
    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const persistedGrade = prisma.submission.update.mock.calls.at(-1)?.[0].data;

    getLLMCompletion.mockResolvedValueOnce(modelOutput);
    prisma.submissionActivity.create.mockReset();
    prisma.submission.findFirst.mockResolvedValueOnce(
      mockSubmission({
        id: 'ap-repeat-sub',
        text: 'A repeated AP response.',
        ...persistedGrade,
        updatedAt: new Date('2026-08-20T12:01:00.000Z'),
        document: apDocument,
      })
    );
    const repeatForm = new FormData();
    repeatForm.append('submissionId', 'ap-repeat-sub');
    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: repeatForm,
      }),
    } as any);

    expect((response as { data: { success: boolean } }).data.success).toBe(
      true
    );
    expect(prisma.submissionActivity.create).toHaveBeenCalledTimes(1);
    expect(prisma.submissionActivity.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        eventType: 'submission.grading_assistant_updated',
        changes: {},
        metadata: expect.objectContaining({
          rubricMode: 'ap_history',
          rubricId: 'ap-history-dbq-2026',
        }),
      })
    );
  });

  test('grades AP History LEQ with canonical keys, ignores DBQ-only keys, and caps scoring at snapshot total', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        rubricVersion: 'ap-history-leq-2026',
        points: {
          thesis: {
            earned: true,
            comment: 'The thesis makes a defensible claim.',
          },
          contextualization: {
            earned: true,
            comment:
              'The essay situates the Market Revolution in the early republic.',
          },
          evidence: {
            earned: true,
            comment:
              'The essay uses specific evidence about canals and factories.',
          },
          analysis_reasoning: {
            earned: true,
            comment: 'The essay explains change over time.',
          },
          complexity: {
            earned: 'true',
            comment: 123,
          },
          document_use_describes: {
            earned: true,
            comment: 'This DBQ-only point must not count or persist for LEQ.',
          },
          sourcing: {
            earned: true,
            comment: 'This DBQ-only point must not count or persist for LEQ.',
          },
        },
        overallComment:
          'Jordan, your LEQ uses evidence effectively and should develop more complexity.',
      })
    );

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'ap-leq-sub-1',
        text: 'The Market Revolution changed society through wage labor, transportation, and regional specialization.',
        document: {
          id: 'ap-leq-doc-1',
          membershipId: 'student-profile-1',
          assignment: {
            apHistorySnapshot: leqSnapshot,
            class: { schoolId: 'school-1' },
          },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'ap-leq-sub-1');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(payload.success).toBe(true);
    expect(payload.rubricScores).toEqual({
      schemaVersion: 1,
      rubricId: 'ap-history-leq-2026',
      totalPoints: 6,
      earnedPoints: 4,
      points: {
        thesis: {
          earned: true,
          comment: 'The thesis makes a defensible claim.',
        },
        contextualization: {
          earned: true,
          comment:
            'The essay situates the Market Revolution in the early republic.',
        },
        evidence: {
          earned: true,
          comment:
            'The essay uses specific evidence about canals and factories.',
        },
        analysis_reasoning: {
          earned: true,
          comment: 'The essay explains change over time.',
        },
        complexity: {
          earned: false,
          comment: '',
        },
        supporting_evidence: {
          earned: false,
          comment: '',
        },
      },
    });
    expect(
      (payload.rubricScores as any).points.document_use_describes
    ).toBeUndefined();
    expect((payload.rubricScores as any).points.sourcing).toBeUndefined();
  });

  test('returns a 502 response when AP History output omits the points object', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        rubricVersion: 'ap-history-dbq-2026',
        overallComment: 'Jordan, this AP response is missing point data.',
      })
    );

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'ap-sub-malformed',
        text: 'Reconstruction changed political rights through amendments.',
        document: {
          id: 'ap-doc-malformed',
          membershipId: 'student-profile-1',
          assignment: {
            apHistorySnapshot: dbqSnapshot,
            class: { schoolId: 'school-1' },
          },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'ap-sub-malformed');

    const response = (await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any)) as {
      init?: {
        status?: number;
      };
      data: Record<string, unknown>;
    };

    expect(response.init?.status).toBe(502);
    expect(response.data).toEqual({
      success: false,
      message: 'Grading Assistant returned malformed data. Please try again.',
    });
    expect(prisma.submission.update).not.toHaveBeenCalled();
  });

  test('lets AP History persistence failures throw normally after valid model output', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        rubricVersion: 'ap-history-dbq-2026',
        points: {
          thesis: { earned: true, comment: 'Defensible thesis.' },
          contextualization: {
            earned: false,
            comment: 'Needs broader context.',
          },
          document_use_describes: {
            earned: false,
            comment: 'Needs documents.',
          },
          document_use_supports_argument: {
            earned: false,
            comment: 'Needs argument support.',
          },
          outside_evidence: {
            earned: false,
            comment: 'Needs outside evidence.',
          },
          sourcing: { earned: false, comment: 'Needs sourcing.' },
          complexity: { earned: false, comment: 'Needs complexity.' },
        },
        overallComment: 'Jordan, this DBQ has a defensible thesis.',
      })
    );
    prisma.submission.update.mockRejectedValueOnce(new Error('database down'));
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'ap-sub-db-failure',
        text: 'Reconstruction changed political rights through amendments.',
        document: {
          id: 'ap-doc-db-failure',
          membershipId: 'student-profile-1',
          assignment: {
            apHistorySnapshot: dbqSnapshot,
            class: { schoolId: 'school-1' },
          },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'ap-sub-db-failure');

    await expect(
      action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any)
    ).rejects.toThrow('database down');
  });

  test('returns 409 and rolls back activity when an AP History AI grade is stale', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        rubricVersion: 'ap-history-dbq-2026',
        points: {
          thesis: { earned: true, comment: 'Defensible thesis.' },
          contextualization: {
            earned: false,
            comment: 'Needs broader context.',
          },
          document_use_describes: {
            earned: false,
            comment: 'Needs documents.',
          },
          document_use_supports_argument: {
            earned: false,
            comment: 'Needs argument support.',
          },
          outside_evidence: {
            earned: false,
            comment: 'Needs outside evidence.',
          },
          sourcing: { earned: false, comment: 'Needs sourcing.' },
          complexity: { earned: false, comment: 'Needs complexity.' },
        },
        overallComment: 'Jordan, this DBQ has a defensible thesis.',
      })
    );
    prisma.submission.update.mockRejectedValueOnce({ code: 'P2025' });
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'ap-sub-stale',
        text: 'Reconstruction changed political rights through amendments.',
        document: {
          id: 'ap-doc-stale',
          membershipId: 'student-profile-1',
          assignment: {
            apHistorySnapshot: dbqSnapshot,
            class: { schoolId: 'school-1' },
          },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      })
    );

    const form = new FormData();
    form.append('submissionId', 'ap-sub-stale');
    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    expect((response as { init?: { status?: number } }).init?.status).toBe(409);
    expect(prisma.submissionGradingAssistantRun.create).not.toHaveBeenCalled();
    expect(prisma.submissionActivity.create).not.toHaveBeenCalled();
  });

  test('repairs a top-level categories array response from the model', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion
      .mockResolvedValueOnce(buildRubricCategoriesJson())
      .mockResolvedValueOnce(buildOverallCommentJson())
      .mockResolvedValueOnce(
        JSON.stringify({
          issues: [
            {
              excerpt: 'Frozen',
              kind: 'error',
              message: 'This phrase needs a stronger verb choice.',
            },
          ],
        })
      );

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-4' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-4');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(payload.success).toBe(true);
    expect(payload.overallComment).toBe(
      'Jordan, this draft has clear progress and focus.'
    );
    expect(Object.keys(payload.rubricScores ?? {})).toEqual(rubricKeys);
    expect(getLLMCompletion).toHaveBeenCalledTimes(3);
  });

  test('returns a 502 response when the model returns an empty categories array', async () => {
    getLLMCompletion.mockReset();
    getLLMCompletion
      .mockResolvedValueOnce(JSON.stringify([]))
      .mockResolvedValueOnce(JSON.stringify([]));

    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({ id: 'sub-5' })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-5');

    const response = (await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any)) as {
      init?: {
        status?: number;
      };
      data: Record<string, unknown>;
    };

    expect(response.init?.status).toBe(502);
    expect(response.data).toEqual({
      success: false,
      message: 'Grading Assistant returned malformed data. Please try again.',
    });
  });

  describe('per-category grammar highlighting', () => {
    function customRubricCategory(overrides: Record<string, unknown> = {}) {
      return {
        key: 'daily_habit',
        label: 'Daily Habit',
        description: 'Did the student write today?',
        weight: 1,
        ...overrides,
      };
    }

    function mockCustomRubricSubmission(id: string) {
      return mockSubmission({
        id,
        document: {
          id: `doc-${id}`,
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-legacy',
          assignmentType: {
            id: 'assignment-type-legacy',
            kind: null,
            title: 'Daily Pages',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      });
    }

    async function gradeWithCategories(
      id: string,
      categories: Record<string, unknown>[]
    ) {
      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          gradingPromptConfigJson: {
            gradingInstructions: 'Grade against this rubric.',
          },
          rubricJson: { categories },
        })
      );
      prisma.submission.findFirst.mockResolvedValue(
        mockCustomRubricSubmission(id)
      );
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: categories.map((category) => ({
              key: category.key,
              score: 3,
              comment: `Comment for ${category.key}`,
            })),
            overallComment: 'Jordan, this draft has clear progress.',
          })
        )
        .mockResolvedValue(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', id);
      await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
    }

    async function gradeTimed(
      id: string,
      writingTimeMinutes: number | null,
      tutorEnabled?: boolean,
      paragraphMode?: string | null
    ) {
      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          gradingPromptConfigJson: { gradingInstructions: 'Grade against this rubric.' },
          rubricJson: { categories: [customRubricCategory()] },
        })
      );
      const base = mockCustomRubricSubmission(id);
      const submission = {
        ...base,
        document: {
          ...base.document,
          assignment: {
            id: `assignment-${id}`,
            prompt: 'Is it possible to be honest and kind at once?',
            writingTimeMinutes,
            ...(tutorEnabled === undefined ? {} : { tutorEnabled }),
            ...(paragraphMode === undefined ? {} : { paragraphMode }),
          },
        },
      };
      prisma.submission.findFirst.mockResolvedValue(submission);
      prisma.assignment.findUnique.mockResolvedValue({
        assignmentTypeId: 'assignment-type-legacy',
        rubricRevision: null,
      });
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: [{ key: 'daily_habit', score: 5, comment: 'Clear.' }],
            overallComment: 'Jordan, this lands.',
          })
        )
        .mockResolvedValue(JSON.stringify({ issues: [] }));
      const form = new FormData();
      form.append('submissionId', id);
      await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const byKind = (kind: string) =>
        getLLMCompletion.mock.calls.find(
          (call: any[]) => call[0]?.metadata?.kind === kind
        )?.[0];
      return { grading: byKind('rubric-evaluation'), grammar: byKind('grammar-issues') };
    }

    test('tells the grading assistant when the tutor was off: a cold write', async () => {
      const { grading } = await gradeTimed('sub-cold', 15, false);

      expect(grading.messages[0].content).toContain('Cold write:');
    });

    test('says nothing about a cold write when the tutor was on', async () => {
      const { grading } = await gradeTimed('sub-tutored', 15, true);

      expect(grading.messages[0].content).not.toContain('Cold write');
    });

    /**
     * Daily Pages paragraph type and writing time were removed. An old
     * assignment may still have both stored; neither the grading assistant
     * nor the grammar checker is ever told about them.
     */
    test('the grading assistant ignores a stored paragraph type and writing time', async () => {
      const { grading } = await gradeTimed('sub-stored', 10, true, 'analyze');

      expect(grading.messages[0].content).not.toContain('Paragraph type');
      expect(grading.messages[0].content).not.toContain('Writing time');
      expect(grading.system).not.toContain('Paragraph type');
      expect(grading.system).not.toContain('Writing time');
    });

    test('the grammar checker reads the work as untimed, whatever is stored', async () => {
      const { buildGrammarCheckerSystemPrompt } = await import(
        '~/domain/grading/grammar-checker-prompts'
      );
      const { grammar } = await gradeTimed('sub-stored-grammar', 10);

      expect(grammar.system).toBe(buildGrammarCheckerSystemPrompt());
      expect(grammar.messages[0].content).toMatch(
        /^Essay:\n[\s\S]*\n\nReturn up to 15 issues\.$/
      );
    });

    test('a cold write with a stored writing time is still only a cold write', async () => {
      const { grading } = await gradeTimed('sub-stored-cold', 10, false);

      expect(grading.messages[0].content).toContain('Cold write:');
      expect(grading.messages[0].content).not.toContain('Writing time');
    });

    test('never reads the removed flag', async () => {
      await gradeTimed('sub-no-flag', 10, true, 'analyze');

      expect(prisma.setting.findUnique).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: { name: 'feature_flag.daily_pages_paragraph_type_and_writing_time' },
        })
      );
    });

    function grammarCallCount() {
      return getLLMCompletion.mock.calls.filter(
        (call: any[]) => call[0]?.metadata?.kind === 'grammar-issues'
      ).length;
    }

    test('still runs for a custom rubric that says nothing about grammar highlighting', async () => {
      await gradeWithCategories('sub-grammar-default', [
        customRubricCategory(),
      ]);

      expect(grammarCallCount()).toBe(1);
      expect(
        prisma.submission.update.mock.calls.at(-1)?.[0].data.grammarIssues
      ).not.toBeNull();
    });

    test('is skipped entirely when every category opts out', async () => {
      await gradeWithCategories('sub-grammar-off', [
        customRubricCategory({ grammarHighlighting: false }),
      ]);

      expect(grammarCallCount()).toBe(0);
      // An empty issue set, so re-grading clears highlights an earlier run left.
      expect(
        prisma.submission.update.mock.calls.at(-1)?.[0].data.grammarIssues
      ).toEqual({ version: 1, issues: [] });
    });

    test('still runs when at least one category opts in, and the retry pass finds the custom grammar category', async () => {
      await gradeWithCategories('sub-grammar-mixed', [
        customRubricCategory({ weight: 0.5, grammarHighlighting: false }),
        customRubricCategory({
          key: 'syntax_and_style',
          label: 'Syntax and Style',
          weight: 0.5,
          grammarHighlighting: true,
        }),
      ]);

      // Two calls: the first pass, plus the low-score retry — which only fires
      // because the flagged category is now found by its flag rather than by a
      // hardcoded `grammar_and_mechanics` key match.
      expect(grammarCallCount()).toBe(2);
    });

    test('records the per-category options in the frozen rubric snapshot', async () => {
      await gradeWithCategories('sub-grammar-snapshot', [
        customRubricCategory({
          grammarHighlighting: false,
          feedbackEnabled: false,
          scoreLabels: [{ value: 3, label: 'Showed up' }],
        }),
      ]);

      const snapshot =
        prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data
          .assignmentTypeRubricSnapshot as {
          categories: Record<string, unknown>[];
        };

      expect(snapshot.categories[0]).toMatchObject({
        key: 'daily_habit',
        grammarHighlighting: false,
        feedbackEnabled: false,
        scoreLabels: [{ value: 3, label: 'Showed up' }],
      });
    });
  });

  test('accepts an extra grammar category when the assignment grammar toggle is off', async () => {
    const rubricCategories = [
      {
        key: 'thesis_and_content',
        label: 'Thesis/Content',
        description: 'Clear thesis.',
        weight: 0.6,
        grammarHighlighting: false,
      },
      {
        key: 'grammar_and_mechanics',
        label: 'Grammar/Syntax',
        description: 'Conventions.',
        weight: 0.4,
        grammarHighlighting: true,
      },
    ];

    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        gradingPromptConfigJson: {
          gradingInstructions:
            'Evaluate thesis and content and grammar_and_mechanics.',
        },
        rubricJson: { categories: rubricCategories },
      })
    );

    const base = mockSubmission({ id: 'sub-assignment-grammar-off' });
    prisma.submission.findFirst.mockResolvedValue({
      ...base,
      document: {
        ...base.document,
        assignment: {
          id: 'assignment-grammar-off',
          grammarGradingEnabled: false,
          gradingAssistantStrictnessLevel: null,
          tutorEnabled: true,
          prompt: 'Write a thesis-driven essay.',
          pointValue: null,
          exitTicketConfigJson: null,
        },
      },
    });
    prisma.assignment.findUnique.mockResolvedValue({
      assignmentTypeId: 'assignment-type-legacy',
      rubricRevision: null,
    });

    getLLMCompletion.mockReset();
    getLLMCompletion.mockImplementation(
      async (args: { metadata?: { kind?: string } }) => {
        if (args.metadata?.kind === 'grammar-issues') {
          return JSON.stringify({ issues: [] });
        }
        return JSON.stringify({
          categories: [
            { key: 'thesis_and_content', score: 4, comment: 'Strong thesis.' },
            {
              key: 'grammar_and_mechanics',
              score: 3,
              comment: 'Some grammar issues.',
            },
          ],
          overallComment: 'Jordan, strong work overall.',
        });
      }
    );

    const form = new FormData();
    form.append('submissionId', 'sub-assignment-grammar-off');

    const response = await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);
    const payload = (response as { data: Record<string, unknown> }).data;

    expect(payload.success).toBe(true);
    expect(Object.keys(payload.rubricScores ?? {})).toEqual([
      'thesis_and_content',
    ]);
    expect(payload.rubricScores).not.toHaveProperty('grammar_and_mechanics');
  });

  test('scores mixed 5- and 20-point sections as one weighted percentage', async () => {
    const bands = (max: number) => [
      { min: 0, max: 0, label: 'Absent', description: 'Missing.' },
      {
        min: 1,
        max,
        label: 'Present',
        description: 'Score inside this raw-point range.',
      },
    ];
    const categories = [
      {
        key: 'introduction',
        label: 'Introduction',
        description: 'Purposeful setup.',
        weight: 0.1,
        bands: bands(5),
        grammarHighlighting: false,
      },
      {
        key: 'country_1',
        label: 'Country 1',
        description: 'Two business-communication topics.',
        weight: 0.4,
        bands: bands(20),
        grammarHighlighting: false,
      },
      {
        key: 'country_2',
        label: 'Country 2',
        description: 'Two business-communication topics.',
        weight: 0.4,
        bands: bands(20),
        grammarHighlighting: false,
      },
      {
        key: 'conclusion',
        label: 'Conclusion',
        description: 'Comparative insight.',
        weight: 0.1,
        bands: bands(5),
        grammarHighlighting: false,
      },
    ];

    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'assignment-type-gba300',
        title: 'GBA 300: International Etiquette',
        scoringScaleJson: {
          type: 'weighted_percent',
          minScore: 0,
          maxScore: 20,
          step: 1,
        },
        rubricJson: { categories },
        gradingPromptConfigJson: {
          gradingInstructions: 'Use raw points inside each category band.',
        },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-gba300',
        document: {
          ...mockSubmission().document,
          assignmentTypeId: 'assignment-type-gba300',
          assignmentType: {
            id: 'assignment-type-gba300',
            kind: null,
            title: 'GBA 300: International Etiquette',
          },
        },
      })
    );
    getLLMCompletion.mockReset();
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        categories: [
          { key: 'introduction', score: 5, comment: 'Purposeful setup.' },
          { key: 'country_1', score: 18, comment: 'Specific analysis.' },
          { key: 'country_2', score: 16, comment: 'Clear comparison.' },
          { key: 'conclusion', score: 4, comment: 'Useful synthesis.' },
        ],
        overallComment: 'Jordan, the comparison is clear and specific.',
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-gba300');
    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
    expect(stored.numericPercentage).toBe(91);
    expect(stored.overallScore).toBe(86);
    expect(stored.score).toBe('91% (A)');
    expect(stored.rubricScores.introduction.score).toBe(5);
    expect(stored.rubricScores.country_1.score).toBe(18);
  });

  test('adds up a 4-4-2 rubric on Rubric points instead of averaging it', async () => {
    const pointBands = (max: number) =>
      Array.from({ length: max + 1 }, (_, value) => ({
        min: value,
        max: value,
        label: String(value),
        description: `Score point ${value}.`,
      }));
    const categories = [
      { key: 'purpose_organization', label: 'Purpose/Organization', description: 'Focus and structure.', weight: 40, bands: pointBands(4), grammarHighlighting: false },
      { key: 'evidence_elaboration', label: 'Evidence/Elaboration', description: 'Support from the text.', weight: 40, bands: pointBands(4), grammarHighlighting: false },
      { key: 'conventions', label: 'Conventions', description: 'Grammar, usage, mechanics.', weight: 20, bands: pointBands(2), grammarHighlighting: false },
    ];

    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'assignment-type-acap',
        title: 'ACAP Text-Dependent Writing',
        scoringScaleJson: { type: 'rubric_points', minScore: 0, maxScore: 4 },
        rubricJson: { categories },
        gradingPromptConfigJson: { gradingInstructions: 'Score each domain on its own range.' },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-acap',
        document: {
          ...mockSubmission().document,
          assignmentTypeId: 'assignment-type-acap',
          assignmentType: { id: 'assignment-type-acap', kind: null, title: 'ACAP Text-Dependent Writing' },
        },
      })
    );
    getLLMCompletion.mockReset();
    // Returned out of order on purpose: ranges are matched by key.
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        categories: [
          { key: 'conventions', score: 2, comment: 'Clean.' },
          { key: 'purpose_organization', score: 4, comment: 'Focused.' },
          { key: 'evidence_elaboration', score: 3, comment: 'Mostly supported.' },
        ],
        overallComment: 'Jordan, your essay stays focused on the passage.',
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-acap');
    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
    expect(stored.overallScore).toBe(9);
    expect(stored.score).toBe('9/10');
    expect(stored.numericPercentage).toBeNull();
    expect(stored.rubricScores.conventions.score).toBe(2);
  });

  test('rejects a Conventions score above its own 0-2 range', async () => {
    const pointBands = (max: number) =>
      Array.from({ length: max + 1 }, (_, value) => ({
        min: value,
        max: value,
        label: String(value),
        description: '',
      }));
    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'assignment-type-acap',
        title: 'ACAP Text-Dependent Writing',
        scoringScaleJson: { type: 'rubric_points', minScore: 0, maxScore: 4 },
        rubricJson: {
          categories: [
            { key: 'purpose_organization', label: 'Purpose/Organization', description: 'P', weight: 40, bands: pointBands(4), grammarHighlighting: false },
            { key: 'conventions', label: 'Conventions', description: 'C', weight: 20, bands: pointBands(2), grammarHighlighting: false },
          ],
        },
        gradingPromptConfigJson: { gradingInstructions: 'Score each domain on its own range.' },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-acap-over',
        document: {
          ...mockSubmission().document,
          assignmentTypeId: 'assignment-type-acap',
          assignmentType: { id: 'assignment-type-acap', kind: null, title: 'ACAP Text-Dependent Writing' },
        },
      })
    );
    getLLMCompletion.mockReset();
    const overRange = JSON.stringify({
      categories: [
        { key: 'purpose_organization', score: 4, comment: 'Focused.' },
        { key: 'conventions', score: 4, comment: 'Clean.' },
      ],
      overallComment: 'Jordan, strong work.',
    });
    getLLMCompletion.mockResolvedValue(overRange);

    const form = new FormData();
    form.append('submissionId', 'sub-acap-over');
    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const stored = prisma.submission.update.mock.calls.at(-1)?.[0]?.data;
    // A 4 is never recorded for a 0-2 category.
    expect(stored?.rubricScores?.conventions?.score ?? null).not.toBe(4);
    getLLMCompletion.mockReset();
  });

  test('a weighted rubric ignores unsolicited holistic overallTier/overallPoints in model output', async () => {
    const bands = (max: number) => [
      { min: 0, max: 0, label: 'Absent', description: 'Missing.' },
      { min: 1, max, label: 'Present', description: 'Inside range.' },
    ];
    const categories = [
      { key: 'alpha', label: 'Alpha', description: 'A', weight: 0.5, bands: bands(20), grammarHighlighting: false },
      { key: 'beta', label: 'Beta', description: 'B', weight: 0.5, bands: bands(20), grammarHighlighting: false },
    ];

    prisma.assignmentType.findUnique.mockResolvedValue(
      mockAssignmentType({
        id: 'assignment-type-weighted',
        title: 'Weighted Two-Section',
        scoringScaleJson: { type: 'weighted_percent', minScore: 0, maxScore: 20, step: 1 },
        rubricJson: { categories },
        gradingPromptConfigJson: { gradingInstructions: 'Use raw points inside each band.' },
      })
    );
    prisma.submission.findFirst.mockResolvedValue(
      mockSubmission({
        id: 'sub-weighted',
        document: {
          ...mockSubmission().document,
          assignmentTypeId: 'assignment-type-weighted',
          assignmentType: { id: 'assignment-type-weighted', kind: null, title: 'Weighted Two-Section' },
        },
      })
    );
    getLLMCompletion.mockReset();
    // Include stray holistic fields that must be ignored for weighted rubrics.
    getLLMCompletion.mockResolvedValueOnce(
      JSON.stringify({
        categories: [
          { key: 'alpha', score: 16, comment: 'Solid.' },
          { key: 'beta', score: 18, comment: 'Strong.' },
        ],
        overallTier: 'excellent',
        overallPoints: 20,
        overallComment: 'Jordan, balanced performance.',
      })
    );

    const form = new FormData();
    form.append('submissionId', 'sub-weighted');
    await action({
      request: new Request('https://example.com/api/domain/grade-essay-ai', {
        method: 'POST',
        body: form,
      }),
    } as any);

    const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
    // Weighted percent: (16/20*50 + 18/20*50) = 85, plus beginner +5% -> 90
    expect(stored.numericPercentage).toBe(90);
    expect(stored.letterGrade).toBe('A');
    expect(stored.score).toBe('90% (A)');
    // No holistic meta should be recorded.
    expect(stored.aiMeta.holistic).toBeUndefined();
    expect(stored.aiMeta.scoringMode).toBe('weighted_categories');
  });

  describe('a Class Starter submission', () => {
    function mockClassStarterSubmission(id: string) {
      return mockSubmission({
        id,
        text: 'I kept writing until the ten minutes were up.',
        document: {
          id: `doc-${id}`,
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-class-starter',
          assignmentType: {
            id: 'assignment-type-class-starter',
            kind: 'class_starter',
            title: 'Class Starter',
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
      });
    }

    async function gradeClassStarter(id: string, engagementScore = 2) {
      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          id: 'assignment-type-class-starter',
          title: 'Class Starter',
          kind: 'class_starter',
        })
      );
      prisma.submission.findFirst.mockResolvedValue(
        mockClassStarterSubmission(id)
      );
      getLLMCompletion.mockReset();
      getLLMCompletion.mockResolvedValue(
        JSON.stringify({
          categories: [{ key: 'engagement', score: engagementScore }],
          overallComment: 'Jordan, you stayed with the thought all the way.',
        })
      );

      const form = new FormData();
      form.append('submissionId', id);
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      return response;
    }

    function gradingCall() {
      return getLLMCompletion.mock.calls.find(
        (call: any[]) => call[0]?.metadata?.kind === 'rubric-evaluation'
      )?.[0];
    }

    test('grades on the Class Starter rubric without the assignment type saving one', async () => {
      await gradeClassStarter('sub-class-starter-config');

      const run =
        prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data;
      expect(run.source).toBe('class-starter-default');
      expect(
        (
          run.assignmentTypeRubricSnapshot as { categories: { key: string }[] }
        ).categories.map((category) => category.key)
      ).toEqual(['engagement']);
    });

    test('asks the model for one engagement judgment on the 0-3 scale', async () => {
      await gradeClassStarter('sub-class-starter-prompt');

      const call = gradingCall();
      expect(call.system).toContain('Make one judgment: Engagement.');
      expect(call.system).toContain('integers 0-3');
      expect(call.messages[0].content).toContain(
        'Score meanings: 0 = Absent; 1 = Hardly there; 2 = Showed up; 3 = All in'
      );
    });

    test('asks for overall feedback only, never per-category feedback', async () => {
      await gradeClassStarter('sub-class-starter-feedback');

      const call = gradingCall();
      expect(call.system).not.toContain('"comment": string');
      expect(call.system).toContain(
        'Do not write per-category feedback. Student-facing feedback belongs in overallComment; private observations belong only in teacherNote.'
      );
      expect(call.system).toContain('"overallComment": string');
    });

    test('never asks for grammar or syntax highlighting', async () => {
      await gradeClassStarter('sub-class-starter-grammar');

      const call = gradingCall();
      expect(call.system.toLowerCase()).not.toContain('grammar');
      expect(call.system.toLowerCase()).not.toContain('syntax');
      expect(call.system.toLowerCase()).not.toContain('highlight');
      expect(call.messages[0].content).toContain(
        'Do not grade grammar, spelling, punctuation, or formatting'
      );
      expect(
        getLLMCompletion.mock.calls.filter(
          (call: any[]) => call[0]?.metadata?.kind === 'grammar-issues'
        )
      ).toHaveLength(0);
      expect(
        prisma.submission.update.mock.calls.at(-1)?.[0].data.grammarIssues
      ).toEqual({ version: 1, issues: [] });
    });

    test('accepts a scored category with no comment and stores an empty one', async () => {
      await gradeClassStarter('sub-class-starter-score', 3);

      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.rubricScores).toEqual({
        engagement: { score: 3, comment: '', isAi: true },
      });
      expect(stored.overallComment).toBe(
        'Jordan, you stayed with the thought all the way.'
      );
    });

    test('grades out of 3 points rather than as a percentage', async () => {
      await gradeClassStarter('sub-class-starter-grade', 3);

      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.score).toBe('3/3');
      expect(stored.numericPercentage).toBeNull();
      expect(stored.letterGrade).toBeNull();
    });

    test('grades Absent as a real score rather than a missing one', async () => {
      await gradeClassStarter('sub-class-starter-absent', 0);

      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.rubricScores).toEqual({
        engagement: { score: 0, comment: '', isAi: true },
      });
    });
  });

  describe('the revised production Daily Pages library rubric', () => {
    async function gradeRevisedDailyPages(engagementScore: number, pointValue = 30, pin?: 'current' | 'legacy') {
      const { STARTER_RUBRICS, DAILY_PAGES_RUBRIC_NAME } = await import('~/domain/rubrics/starter-rubrics');
      const schema = STARTER_RUBRICS.find(r => r.name === DAILY_PAGES_RUBRIC_NAME)!;
      prisma.assignmentType.findUnique.mockResolvedValue(mockAssignmentType({
        id: 'daily-pages-production', title: 'Daily Pages', kind: 'daily_pages',
        rubric: { name: schema.name, schemaJson: schema },
      }));
      prisma.submission.findFirst.mockResolvedValue(mockSubmission({
        id: 'daily-pages-band',
        document: {
          ...mockSubmission().document,
          assignmentTypeId: 'daily-pages-production',
          assignmentType: { id: 'daily-pages-production', kind: 'daily_pages', title: 'Daily Pages' },
          assignment: { id: 'daily-assignment', prompt: 'Describe a place that matters to you.', pointValue },
        },
      }));
      const pinnedSchema = structuredClone(schema);
      if (pin === 'legacy') {
        delete pinnedSchema.outputSchema.assignmentPointScaling;
        delete pinnedSchema.outputSchema.scoringMode;
        delete pinnedSchema.scoringMode;
        pinnedSchema.scoringScale.step = 10;
        pinnedSchema.scoringScale.maxScore = 30;
        pinnedSchema.scoringScale.compositeMax = 30;
        delete pinnedSchema.rubric.categories[0].bands;
      }
      prisma.assignment.findUnique.mockResolvedValue({
        assignmentTypeId: 'daily-pages-production',
        rubricRevision: pin ? { id: 'pinned-revision', version: pin === 'legacy' ? 5 : 7, rubricName: schema.name, schemaJson: pinnedSchema } : null,
      });
      getLLMCompletion.mockReset();
      getLLMCompletion.mockResolvedValue(JSON.stringify({
        categories: [{ key: 'engagement_with_prompt', score: engagementScore }],
        overallComment: 'Jordan, the kitchen detail brings the memory alive.',
      }));
      const form = new FormData();
      form.append('submissionId', 'daily-pages-band');
      return action({ request: new Request('https://example.com/api/domain/grade-essay-ai', { method: 'POST', body: form }) } as any);
    }

    test.each([0, 7, 13, 17, 18, 23, 30])('preserves %i raw points in storage, response and the immutable suggestion', async (score) => {
      const response = await gradeRevisedDailyPages(score);
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored).toMatchObject({ overallScore: score, score: `${score}/30`, numericPercentage: null, letterGrade: null });
      expect(stored.rubricScores.engagement_with_prompt.score).toBe(score);
      const run = prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data;
      expect(run.assignmentTypeRubricSnapshot.step).toBe(1);
      expect(run.metadata.output.score).toBe(`${score}/30`);
      expect((response as any).data.score).toBe(`${score}/30`);
      const call = getLLMCompletion.mock.calls.find((call: any[]) => call[0]?.metadata?.kind === 'rubric-evaluation')?.[0];
      expect(call.messages[0].content).toContain('Assignment prompt: Describe a place that matters to you.');
      expect(getLLMCompletion.mock.calls.filter((call: any[]) => call[0]?.metadata?.kind === 'grammar-issues')).toHaveLength(0);
    });

    test.each([undefined, 'current'] as const)('grades a new 90-point assignment directly at 55/90 with pin %s', async (pin) => {
      const response = await gradeRevisedDailyPages(55, 90, pin);
      expect((response as any).data).toMatchObject({ success: true, overallScore: 55, score: '55/90', rubricConfig: { maxScore: 90, step: 1 } });
      expect(prisma.submission.update.mock.calls.at(-1)?.[0].data).toMatchObject({ overallScore: 55, score: '55/90', numericPercentage: null, letterGrade: null });
      const snapshot = prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data.assignmentTypeRubricSnapshot;
      expect(snapshot.maxScore).toBe(90);
      expect(snapshot.categories[0].bands.map((band: any) => [band.min, band.max])).toEqual([[0, 62], [63, 71], [72, 80], [90, 90]]);
      const call = getLLMCompletion.mock.calls.find((call: any[]) => call[0]?.metadata?.kind === 'rubric-evaluation')?.[0];
      expect(call.system).toContain('"score": 0-90');
      expect(call.messages[0].content).toContain('Good');
      expect(call.messages[0].content).toContain('90');
    });

    test('scales a 10-point assignment and clamps a score in its scaled gap', async () => {
      const response = await gradeRevisedDailyPages(7, 10, 'current');
      expect((response as any).data.score).toBe('7/10');
      prisma.submission.update.mockClear();
      const clamped = await gradeRevisedDailyPages(9, 10, 'current');
      expect((clamped as any).data.success).toBe(true);
      expect((clamped as any).data.overallScore).toBe(8);
      expect(prisma.submission.update).toHaveBeenCalled();
    });

    test('12-point totals expose Brian tier bands (0–7 / 8–9 / 10 / 12) to the model', async () => {
      await gradeRevisedDailyPages(10, 12, 'current');
      const snapshot =
        prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data
          .assignmentTypeRubricSnapshot;
      expect(snapshot.categories[0].bands.map((band: any) => [band.min, band.max])).toEqual(
        [[0, 7], [8, 9], [10, 10], [12, 12]]
      );
      const call = getLLMCompletion.mock.calls.find(
        (entry: any[]) => entry[0]?.metadata?.kind === 'rubric-evaluation'
      )?.[0];
      expect(call.messages[0].content).toContain('0-7');
      expect(call.messages[0].content).toContain('8-9');
      expect(call.messages[0].content).toContain('12');
    });

    test('does not rescale an explicitly pinned legacy rubric on a 90-point assignment', async () => {
      const response = await gradeRevisedDailyPages(20, 90, 'legacy');
      expect((response as any).data).toMatchObject({ score: '20/30', rubricConfig: { maxScore: 30, step: 10 } });
    });

    test.each([27, 28, 29])('clamps %i in a gap between authored tiers to the nearest allowed band', async (score) => {
      const response = await gradeRevisedDailyPages(score);
      expect((response as any).data.success).toBe(true);
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.rubricScores.engagement_with_prompt.score).not.toBe(score);
      expect(prisma.submission.update).toHaveBeenCalled();
    });
  });


  describe('private teacher notes', () => {
    async function gradeWithNote({ enabled = true, response, fallback, managed = false }: { enabled?: boolean; response: unknown; fallback?: unknown; managed?: boolean }) {
      const { STARTER_RUBRICS } = await import('~/domain/rubrics/starter-rubrics');
      const schema = structuredClone(STARTER_RUBRICS.find(r => r.name === 'daily-pages-engagement')!);
      schema.outputSchema.teacherNotesEnabled = enabled;
      prisma.assignmentType.findUnique.mockResolvedValue(mockAssignmentType({
        id: 'daily-pages-production',
        title: 'Daily Pages',
        kind: 'daily_pages',
        rubric: { name: schema.name, schemaJson: schema },
        ...(managed ? { gradingPromptConfigJson: { systemMessageTemplate: '{{grading_instructions}}', userMessageTemplate: '{{document}}' } } : {}),
      }));
      prisma.submission.findFirst.mockResolvedValue(mockSubmission({
        document: {
          assignmentTypeId: 'daily-pages-production',
          assignmentType: { id: 'daily-pages-production', kind: 'daily_pages', title: 'Daily Pages' },
          assignment: { id: 'daily-assignment', prompt: 'Daily prompt.', pointValue: 30 },
        },
      }));
      prisma.assignment.findUnique.mockResolvedValue({
        assignmentTypeId: 'daily-pages-production',
        rubricRevision: null,
      });
      getLLMCompletion.mockReset();
      getLLMCompletion.mockResolvedValueOnce(JSON.stringify(response));
      if (fallback) getLLMCompletion.mockResolvedValueOnce(JSON.stringify(fallback));
      const form = new FormData(); form.append('submissionId', 'sub-1');
      return action({ request: new Request('https://example.com/api/domain/grade-essay-ai', { method: 'POST', body: form }) } as any);
    }
    const categories = [{ key: 'engagement_with_prompt', score: 18 }];
    const teacherNote = 'The final paragraph shifts from short sentences to specialized vocabulary.';
    const overallComment = 'Jordan, your kitchen detail makes the memory vivid.';

    test('stores a separate private observation without score penalty or public feedback contamination', async () => {
      const result = await gradeWithNote({ response: { categories, teacherNote, overallComment } });
      expect((result as any).data.teacherNote).toBe(teacherNote);
      const grade = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(grade.score).toBe('18/30');
      expect(JSON.stringify(grade)).not.toContain(teacherNote);
      const run = prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data;
      expect(run.metadata.teacherNote).toBe(teacherNote);
      expect(JSON.stringify(run.metadata.output)).not.toContain(teacherNote);
      const call = getLLMCompletion.mock.calls[0][0];
      expect(call.system).toContain('"teacherNote"');
    });

    test('overall-comment writer never receives private teacher-note evidence rules', async () => {
      await gradeWithNote({
        response: { categories, teacherNote },
        fallback: { categories, overallComment },
      });
      const writerCall = getLLMCompletion.mock.calls.find(
        (call) => call[0]?.metadata?.kind === 'overall-comment'
      );
      expect(writerCall?.[0].system).not.toContain('Teacher Note rules:');
      expect(writerCall?.[0].system).not.toContain(teacherNote);
    });

    test('persists teacher notes even when legacy outputSchema omits teacherNotesEnabled', async () => {
      const result = await gradeWithNote({ enabled: false, response: { categories, teacherNote, overallComment } });
      expect((result as any).data.teacherNote).toBe(teacherNote);
      expect(
        prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data.metadata
      ).toMatchObject({ teacherNote });
      expect(getLLMCompletion.mock.calls[0][0].system).toContain('"teacherNote"');
    });

    test('retains the separate note while generating missing student feedback with the authored constraints', async () => {
      const result = await gradeWithNote({ response: { categories, teacherNote }, fallback: { overallComment } });
      expect((result as any).data.teacherNote).toBe(teacherNote);
      expect((result as any).data.overallComment).toBe(overallComment);
      const fallbackCall = getLLMCompletion.mock.calls[1][0];
      expect(fallbackCall.system).toContain('Do not include private observations');
      expect(fallbackCall.messages[0].content).toContain('Never mention grammar, spelling, syntax, or organization');
      expect(fallbackCall.messages[0].content).not.toContain(teacherNote);
    });

    test('schema repair keeps a private note separate and obeys the same source constraints', async () => {
      const result = await gradeWithNote({
        response: { categories: [{ key: 'engagement_with_prompt', score: 99 }], teacherNote, overallComment },
        fallback: { categories, teacherNote, overallComment },
      });
      expect((result as any).data.teacherNote).toBe(teacherNote);
      expect((result as any).data.score).toBe('18/30');
      const repair = getLLMCompletion.mock.calls[1][0];
      expect(repair.system).toContain('"teacherNote"');
      expect(repair.system).toContain('Never put them in overallComment');
      expect(repair.messages[0].content).toContain('Never mention grammar, spelling, syntax, or organization');
      expect(prisma.submission.update.mock.calls.at(-1)?.[0].data.overallComment).toBe(overallComment);
    });

    test('schema repair includes teacher-note rules for all rubrics', async () => {
      await gradeWithNote({
        enabled: false,
        response: {
          categories: [{ key: 'engagement_with_prompt', score: 99 }],
          teacherNote,
          overallComment,
        },
        fallback: { categories, teacherNote, overallComment },
      });
      const repair = getLLMCompletion.mock.calls[1][0];
      expect(repair.system).toContain('Teacher Note rules:');
      expect(repair.system).toContain(
        'Private observations belong only in teacherNote'
      );
    });

    test.each(['missing-feedback', 'schema-repair'] as const)('preserves authored system-template constraints during %s', async (mode) => {
      const response = mode === 'missing-feedback'
        ? { categories, teacherNote }
        : { categories: [{ key: 'engagement_with_prompt', score: 99 }], teacherNote, overallComment };
      const result = await gradeWithNote({ managed: true, response, fallback: { categories, teacherNote, overallComment } });
      expect((result as any).data.teacherNote).toBe(teacherNote);
      expect(getLLMCompletion.mock.calls.length).toBeGreaterThan(1);
      const retry = getLLMCompletion.mock.calls[1][0];
      const retryPrompt = retry.system + retry.messages[0].content;
      expect(retryPrompt).toContain('Never mention grammar, spelling, syntax, or organization');
      expect(retryPrompt).toContain('Never evaluate whether the content is correct');
      expect(retryPrompt).toContain('Feedback is 1–3 warm sentences');
      expect(retryPrompt).toMatch(/don['’]t penalize on suspicion/);
      if (mode === 'schema-repair') {
        expect(retry.system).toContain('without supplied comparison writing');
      }
      if (mode === 'missing-feedback') {
        expect(retryPrompt).not.toContain(teacherNote);
        expect(retry.system).not.toContain('"teacherNote":');
        expect(retry.system).not.toContain('Teacher Note rules:');
      }
    });

    test('an empty new note clears the prior suggestion instead of retaining an old observation', async () => {
      const result = await gradeWithNote({ response: { categories, overallComment, teacherNote: '   ' } });
      expect((result as any).data.teacherNote).toBeNull();
      expect(prisma.submissionGradingAssistantRun.create.mock.calls.at(-1)?.[0].data.metadata.teacherNote).toBeNull();
    });
  });

  describe('holistic tier scoring mode', () => {
    function mockHolisticAssignment(overrides: Record<string, unknown> = {}) {
      return mockSubmission({
        id: 'sub-holistic',
        document: {
          id: 'doc-holistic',
          membershipId: 'student-profile-1',
          assignmentTypeId: 'assignment-type-holistic',
          assignmentType: {
            id: 'assignment-type-holistic',
            kind: null,
            title: 'In-class Essay/Analysis (Cristo Rey)',
          },
          assignment: {
            id: 'assignment-holistic',
            prompt: 'Analyze how the author uses a symbol to develop a theme.',
            pointValue: 20,
          },
          classAssignment: { class: { schoolId: 'school-1' } },
          membership: {
            classesAsStudent: [],
            user: { name: 'Jordan Student' },
          },
        },
        ...overrides,
      });
    }

    beforeEach(() => {
      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          id: 'assignment-type-holistic',
          title: 'In-class Essay/Analysis (Cristo Rey)',
          gradingOutputSchemaJson: { schemaVersion: 1, scoringMode: 'holistic_tier' },
          rubricJson: {
            categories: [
              { key: 'thesis_and_content', label: 'Thesis/Content', description: 'Clear defensible claim', weight: 0.2 },
              { key: 'evidence_and_support', label: 'Evidence/Support', description: 'Uses text as evidence', weight: 0.2 },
              { key: 'analysis_and_reasoning', label: 'Analysis & Reasoning', description: 'Explains how evidence supports the claim', weight: 0.25 },
              { key: 'organization', label: 'Organization', description: 'Logical progression', weight: 0.15 },
              { key: 'style_and_voice', label: 'Style & Voice', description: 'Effective language', weight: 0.1 },
              { key: 'style_and_conventions', label: 'Style & Conventions', description: 'Grammar and mechanics', weight: 0.1 },
            ],
          },
          gradingPromptConfigJson: { gradingInstructions: 'Use rubric language exactly.' },
        })
      );
    });

    test('stores points-only grade using the model tier decision', async () => {
      prisma.submission.findFirst.mockResolvedValue(mockHolisticAssignment());
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: [
              { key: 'thesis_and_content', score: 3, comment: 'Clear claim.' },
              { key: 'evidence_and_support', score: 3, comment: 'Two quotations used.' },
              { key: 'analysis_and_reasoning', score: 3, comment: 'Explains meaning.' },
              { key: 'organization', score: 3, comment: 'All elements in order.' },
              { key: 'style_and_voice', score: 3, comment: 'Direct and readable.' },
              { key: 'style_and_conventions', score: 3, comment: 'Minor surface errors only.' },
            ],
            overallTier: 'excellent',
            overallPoints: 18,
            overallComment: 'Jordan, this lands — both quotations are explained and connected.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      const payload = (response as { data: Record<string, unknown> }).data;
      expect(payload.success).toBe(true);
      expect(payload.numericPercentage).toBeNull();
      expect(payload.letterGrade).toBeNull();
      expect(payload.overallScore).toBe(18);
      expect(payload.score).toBe('18/20');
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.numericPercentage).toBeNull();
      expect(stored.letterGrade).toBeNull();
      expect(stored.overallScore).toBe(18);
      expect(stored.score).toBe('18/20');
      expect(stored.aiMeta.scoringMode).toBe('holistic_tier');
    });

    test('clamps points to the chosen tier band and records meta', async () => {
      prisma.submission.findFirst.mockResolvedValue(mockHolisticAssignment());
      getLLMCompletion.mockReset();
      // "good" on a 20-point assignment allows 16–17; request 20 to trigger clamp
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: [
              { key: 'thesis_and_content', score: 3, comment: 'Clear claim.' },
              { key: 'evidence_and_support', score: 3, comment: 'Two quotations used.' },
              { key: 'analysis_and_reasoning', score: 3, comment: 'Explains meaning.' },
              { key: 'organization', score: 3, comment: 'All elements in order.' },
              { key: 'style_and_voice', score: 3, comment: 'Direct and readable.' },
              { key: 'style_and_conventions', score: 3, comment: 'Minor surface errors only.' },
            ],
            overallTier: 'good',
            overallPoints: 20,
            overallComment: 'Jordan, mostly there, with one element thinly done.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      const payload = (response as { data: Record<string, unknown> }).data;
      expect(payload.success).toBe(true);
      expect(payload.score).toBe('17/20'); // clamped to the band top
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.score).toBe('17/20');
      expect(stored.aiMeta.holistic).toMatchObject({
        requestedPoints: 20,
        storedPoints: 17,
        totalPoints: 20,
      });
    });

    const holisticCategories = [
      { key: 'thesis_and_content', score: 3, comment: 'Clear claim.' },
      { key: 'evidence_and_support', score: 3, comment: 'Two quotations used.' },
      { key: 'analysis_and_reasoning', score: 3, comment: 'Explains meaning.' },
      { key: 'organization', score: 3, comment: 'All elements in order.' },
      { key: 'style_and_voice', score: 3, comment: 'Direct and readable.' },
      { key: 'style_and_conventions', score: 3, comment: 'Minor surface errors only.' },
    ];

    test('generates overall feedback when holistic tuple arrives without overallComment', async () => {
      prisma.submission.findFirst.mockResolvedValue(mockHolisticAssignment());
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: holisticCategories,
            overallTier: 'excellent',
            overallPoints: 18,
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            overallComment:
              'Jordan, your thesis and evidence work together clearly.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      expect((response as { data: Record<string, unknown> }).data.success).toBe(
        true
      );
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.overallComment).toBe(
        'Jordan, your thesis and evidence work together clearly.'
      );
      expect(stored.score).toBe('18/20');
      expect(stored.aiMeta.holistic).toMatchObject({
        tier: 'excellent',
        requestedPoints: 18,
        storedPoints: 18,
        totalPoints: 20,
      });
    });

    test('schema repair preserves holistic tier and points', async () => {
      prisma.submission.findFirst.mockResolvedValue(mockHolisticAssignment());
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce('{}')
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: holisticCategories,
            overallTier: 'excellent',
            overallPoints: 18,
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            overallComment: 'Jordan, this is cohesive and well supported.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      expect((response as { data: Record<string, unknown> }).data.success).toBe(
        true
      );
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.score).toBe('18/20');
      expect(stored.aiMeta.holistic).toMatchObject({
        tier: 'excellent',
        requestedPoints: 18,
        storedPoints: 18,
      });
      const repairCall = getLLMCompletion.mock.calls[1][0];
      expect(repairCall.metadata.kind).toBe('rubric-schema-repair');
    });

    test('infers holistic points from Cristo Rey band scores when overallTier is omitted', async () => {
      const cristoRey = await import(
        '~/domain/rubrics/library/cristo-rey-hornbuckle-five-paragraph-essay.json'
      ).then((module) => module.default ?? module);

      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          id: 'assignment-type-hornbuckle',
          title: 'In-class Essay/Analysis (Cristo Rey)',
          scoringScaleJson: cristoRey.scoringScale,
          rubricJson: cristoRey.rubric,
          gradingPromptConfigJson: cristoRey.promptConfig,
          gradingOutputSchemaJson: {
            ...cristoRey.outputSchema,
            scoringMode: 'holistic_tier',
          },
        })
      );
      prisma.submission.findFirst.mockResolvedValue(
        mockHolisticAssignment({
          document: {
            ...mockHolisticAssignment().document,
            assignmentTypeId: 'assignment-type-hornbuckle',
            assignmentType: {
              id: 'assignment-type-hornbuckle',
              kind: null,
              title: 'In-class Essay/Analysis (Cristo Rey)',
            },
          },
        })
      );

      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: {
              thesis_and_purpose: { score: 'Proficient', comment: 'Clear thesis.' },
              evidence: { score: 3, comment: 'Two quotes.' },
              reasoning_or_analysis: { score: 3, comment: 'Explains links.' },
              organization: { score: 3, comment: 'Logical order.' },
              style_and_conventions: { score: 3, comment: 'Clean surface.' },
              assignment_requirements: { score: 3, comment: 'Meets length.' },
            },
            overallComment:
              'Jordan, your thesis and evidence work together clearly.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      const payload = (response as { data: Record<string, unknown> }).data;
      expect(payload.success).toBe(true);
      expect(payload.score).toMatch(/^\d+\/20$/);
      expect(getLLMCompletion.mock.calls.filter(
        (call: any[]) => call[0]?.metadata?.retry === 'holistic-retry'
      )).toHaveLength(0);
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.aiMeta.holistic).toMatchObject({
        tier: 'needs_more',
        totalPoints: 20,
      });
    });

    test('retries once on invalid holistic fields then falls back to weighted with meta', async () => {
      prisma.submission.findFirst.mockResolvedValue(mockHolisticAssignment());
      getLLMCompletion.mockReset();
      // First invalid holistic payload
      getLLMCompletion
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: [
              { key: 'thesis_and_content', score: 3, comment: 'Clear claim.' },
              { key: 'evidence_and_support', score: 3, comment: 'Two quotations used.' },
              { key: 'analysis_and_reasoning', score: 3, comment: 'Explains meaning.' },
              { key: 'organization', score: 3, comment: 'All elements in order.' },
              { key: 'style_and_voice', score: 3, comment: 'Direct and readable.' },
              { key: 'style_and_conventions', score: 3, comment: 'Minor surface errors only.' },
            ],
            overallTier: 'awesome', // invalid
            overallPoints: 'NaN',   // invalid
            overallComment: 'Jordan, solid work.',
          })
        )
        // Retry still invalid
        .mockResolvedValueOnce(
          JSON.stringify({
            categories: [
              { key: 'thesis_and_content', score: 3, comment: 'Clear claim.' },
              { key: 'evidence_and_support', score: 2, comment: 'One quotation.' },
              { key: 'analysis_and_reasoning', score: 3, comment: 'Explains meaning.' },
              { key: 'organization', score: 3, comment: 'All elements in order.' },
              { key: 'style_and_voice', score: 3, comment: 'Direct and readable.' },
              { key: 'style_and_conventions', score: 3, comment: 'Minor surface errors only.' },
            ],
            overallTier: 'legendary',
            overallPoints: 'not-a-number',
            overallComment: 'Jordan, steady.',
          })
        )
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      const form = new FormData();
      form.append('submissionId', 'sub-holistic');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      const payload = (response as { data: Record<string, unknown> }).data;
      expect(payload.numericPercentage).toBeNull();
      expect(payload.letterGrade).toBeNull();
      expect(payload.score).toMatch(/^\d+\/20$/);
      const stored = prisma.submission.update.mock.calls.at(-1)?.[0].data;
      expect(stored.numericPercentage).toBeNull();
      expect(stored.letterGrade).toBeNull();
      expect(stored.score).toMatch(/^\d+\/20$/);
      expect(stored.aiMeta.holisticFallback).toMatchObject({
        reason: 'invalid_output',
        usedPointsFallback: true,
      });
    });
  });

  describe('malformed model output salvage', () => {
    const warnSpy = mock(() => {});
    const originalWarn = console.warn;

    beforeEach(() => {
      warnSpy.mockReset();
      console.warn = warnSpy as typeof console.warn;
    });

    test('clamps an out-of-band rubric score instead of returning 502', async () => {
      const badJson = buildRubricResponseJson(
        Object.fromEntries(
          rubricKeys.map((key) => [key, key === 'thesis_and_content' ? 9 : 3])
        ) as Record<(typeof rubricKeys)[number], number>
      );
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(badJson)
        .mockResolvedValueOnce(badJson)
        .mockResolvedValueOnce(buildOverallCommentJson())
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      prisma.submission.findFirst.mockResolvedValue(mockSubmission({ id: 'sub-salvage-1' }));
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-1');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;

      expect((response as { init?: { status?: number } }).init?.status ?? 200).toBe(200);
      expect(payload.success).toBe(true);
      expect(
        (payload.rubricScores as Record<string, { score: number }>).thesis_and_content
          .score
      ).toBe(5);
    });

    test('salvages missing overallComment via the writer or fallback comment', async () => {
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(buildRubricCategoriesJson())
        .mockResolvedValueOnce(buildOverallCommentJson())
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      prisma.submission.findFirst.mockResolvedValue(mockSubmission({ id: 'sub-salvage-2' }));
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-2');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;

      expect(payload.success).toBe(true);
      expect(payload.overallComment).toBe(
        'Jordan, this draft has clear progress and focus.'
      );
    });

    test('clamps sub-minimum and half-point scores before persisting grades', async () => {
      const badJson = JSON.stringify({
        categories: rubricKeys.map((key) => ({
          key,
          score: key === 'thesis_and_content' ? -1 : 3.5,
          comment: `Comment for ${key}`,
        })),
        overallComment: 'Jordan, this draft has clear progress and focus.',
      });
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(badJson)
        .mockResolvedValueOnce(badJson)
        .mockResolvedValueOnce(buildOverallCommentJson())
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      prisma.submission.findFirst.mockResolvedValue(mockSubmission({ id: 'sub-salvage-half' }));
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-half');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;
      const rubricScores = payload.rubricScores as Record<string, { score: number }>;

      expect(payload.success).toBe(true);
      expect(rubricScores.thesis_and_content.score).toBe(1);
      expect(rubricScores.evidence_and_support.score).toBe(4);
    });

    test('falls back when the overall-comment writer returns invalid JSON', async () => {
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(buildRubricCategoriesJson())
        .mockResolvedValueOnce(JSON.stringify({ overallComment: '' }))
        .mockResolvedValueOnce(JSON.stringify({ issues: [] }));

      prisma.submission.findFirst.mockResolvedValue(mockSubmission({ id: 'sub-salvage-3' }));
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-3');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;

      expect(payload.success).toBe(true);
      expect(payload.overallComment).toBe('Jordan, thank you for sharing your work.');
      expect(
        warnSpy.mock.calls.some(
          (call: unknown[]) =>
            call[0] === 'grading_ai_parse_failed' &&
            (call[1] as { stage?: string } | undefined)?.stage ===
              'overall-comment'
        )
      ).toBe(true);
    });

    test('logs grading_ai_parse_failed and returns 502 for unrecoverable output', async () => {
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(JSON.stringify([]))
        .mockResolvedValueOnce(JSON.stringify([]));

      prisma.submission.findFirst.mockResolvedValue(mockSubmission({ id: 'sub-salvage-4' }));
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-4');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);

      expect((response as { init?: { status?: number } }).init?.status).toBe(502);
      expect(
        warnSpy.mock.calls.some(
          (call: unknown[]) => call[0] === 'grading_ai_parse_failed'
        )
      ).toBe(true);
    });

    test('salvages a truncated thesis-band reply before the repair call can fail', async () => {
      const thesis = await import(
        '~/domain/rubrics/library/thesis-driven-essay.json'
      ).then((module) => module.default ?? module);
      prisma.assignmentType.findUnique.mockResolvedValue(
        mockAssignmentType({
          scoringScaleJson: thesis.scoringScale,
          rubricJson: thesis.rubric,
          gradingPromptConfigJson: thesis.promptConfig,
          gradingOutputSchemaJson: thesis.outputSchema,
        })
      );
      const scores = {
        thesis_and_content: 85,
        organization_and_structure: 92,
        evidence_and_support: 74,
        voice_and_style: 105,
        grammar_and_mechanics: 60,
      };
      const truncated = `{
        "categories": [
          ${rubricKeys
            .map(
              (key) =>
                `{"key":"${key}","score":${scores[key]},"comment":"Category note."}`
            )
            .join(',\n')}
        ],
        "overallComment": "Jordan, this comment was cut off`;
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(truncated)
        .mockResolvedValueOnce('not json {{{');

      prisma.submission.findFirst.mockResolvedValue(
        mockSubmission({ id: 'sub-salvage-truncated' })
      );
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-truncated');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;
      const rubricScores = payload.rubricScores as Record<
        string,
        { score: number }
      >;

      expect((response as { init?: { status?: number } }).init?.status ?? 200).toBe(
        200
      );
      expect(payload.success).toBe(true);
      expect(rubricScores.thesis_and_content.score).toBe(85);
      expect(rubricScores.organization_and_structure.score).toBe(92);
      expect(rubricScores.evidence_and_support.score).toBe(74);
      expect(rubricScores.voice_and_style.score).toBe(100);
      expect(rubricScores.grammar_and_mechanics.score).toBe(60);
      expect(payload.overallComment).toBe(
        'Jordan, thank you for sharing your work.'
      );
      expect(
        getLLMCompletion.mock.calls.some(
          (call: Array<{ metadata?: { kind?: string } }>) =>
            call[0]?.metadata?.kind === 'rubric-schema-repair' ||
            call[0]?.metadata?.kind === 'rubric-missing-category-repair'
        )
      ).toBe(false);
    });

    test('salvages out-of-band scores when the repair reply is truncated', async () => {
      const badJson = JSON.stringify({
        categories: rubricKeys.map((key) => ({
          key,
          score: key === 'thesis_and_content' ? 9 : 3,
          comment: `Comment for ${key}`,
        })),
        overallComment: 'Jordan, this draft has clear progress and focus.',
      });
      getLLMCompletion.mockReset();
      getLLMCompletion
        .mockResolvedValueOnce(badJson)
        .mockResolvedValueOnce('{"overallComment": "cut off mid repair');

      prisma.submission.findFirst.mockResolvedValue(
        mockSubmission({ id: 'sub-salvage-repair-truncated' })
      );
      const form = new FormData();
      form.append('submissionId', 'sub-salvage-repair-truncated');
      const response = await action({
        request: new Request('https://example.com/api/domain/grade-essay-ai', {
          method: 'POST',
          body: form,
        }),
      } as any);
      const payload = (response as { data: Record<string, unknown> }).data;

      expect((response as { init?: { status?: number } }).init?.status ?? 200).toBe(
        200
      );
      expect(payload.success).toBe(true);
      expect(
        (payload.rubricScores as Record<string, { score: number }>)
          .thesis_and_content.score
      ).toBe(5);
      expect(payload.overallComment).toBe(
        'Jordan, this draft has clear progress and focus.'
      );
      expect(
        getLLMCompletion.mock.calls.some(
          (call: Array<{ metadata?: { kind?: string } }>) =>
            call[0]?.metadata?.kind === 'rubric-schema-repair'
        )
      ).toBe(true);
    });

    afterEach(() => {
      console.warn = originalWarn;
    });
  });

});
