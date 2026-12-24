import { beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  assignmentModuleInstruction: {
    count: mock(async () => 0),
    create: mock(),
    update: mock(),
  },
  assignmentType: {
    findUnique: mock(),
  },
  assignmentModule: {
    findFirst: mock(),
    update: mock(),
  },
};

const requireAdmin = mock();
const requireMutableRequest = mock();

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/utils/auth.server', () => ({
  requireAdmin,
  requireMutableRequest,
}));

const { action, loader } = await import('./route');

describe('admin assignment module loader', () => {
  beforeEach(() => {
    requireAdmin.mockReset();
    prisma.assignmentType.findUnique.mockReset();
    prisma.assignmentModule.findFirst.mockReset();
    requireAdmin.mockResolvedValue(undefined);
  });

  test('loads module with the assignment type rubric relation', async () => {
    prisma.assignmentType.findUnique.mockResolvedValue({
      id: 'at-1',
      title: 'Essay',
      rubricJson: { categories: [] },
      rubric: null,
    });
    prisma.assignmentModule.findFirst.mockResolvedValue({
      id: 'mod-1',
      title: 'Draft',
      isSelfGuided: false,
      description: null,
      tutorInstructions: null,
      position: 0,
      rubricAlignmentJson: null,
      instructions: [],
    });

    const response = (await loader({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1'
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never)) as {
      data: { course: { id: string }; module: { id: string } };
    };

    expect(prisma.assignmentType.findUnique).toHaveBeenCalledWith({
      where: { id: 'at-1' },
      include: { rubric: { select: { schemaJson: true } } },
    });
    expect(prisma.assignmentModule.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'mod-1',
        assignmentTypeId: 'at-1',
        deletedAt: null,
      },
      include: {
        instructions: {
          orderBy: { position: 'asc' },
          include: {
            buttons: {
              orderBy: { position: 'asc' },
            },
          },
        },
      },
    });
    expect(response.data.course.id).toBe('at-1');
    expect(response.data.module.id).toBe('mod-1');
  });

  test('uses the selected library rubric for module relationships', async () => {
    prisma.assignmentType.findUnique.mockResolvedValue({
      id: 'at-1',
      title: 'Essay',
      rubricJson: {
        categories: [
          {
            key: 'legacy',
            label: 'Legacy',
            description: 'Legacy category.',
            weight: 1,
          },
        ],
      },
      rubric: {
        schemaJson: {
          name: 'portable-rubric',
          title: 'Portable rubric',
          rubric: {
            categories: [
              {
                key: 'library_category',
                label: 'Library category',
                description: 'Selected from the shared library.',
                weight: 1,
              },
            ],
          },
        },
      },
    });
    prisma.assignmentModule.findFirst.mockResolvedValue({
      id: 'mod-1',
      title: 'Draft',
      isSelfGuided: false,
      description: null,
      tutorInstructions: null,
      position: 0,
      rubricAlignmentJson: null,
      instructions: [],
    });

    const response = await loader({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1'
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    expect(response.data.course.rubricJson).toEqual({
      categories: [expect.objectContaining({ key: 'library_category' })],
    });
  });

  test('returns 404 when module does not belong to assignment type', async () => {
    prisma.assignmentType.findUnique.mockResolvedValue({
      id: 'at-1',
      title: 'Essay',
      rubric: null,
    });
    prisma.assignmentModule.findFirst.mockResolvedValue(null);

    await expect(
      loader({
        request: new Request(
          'https://example.test/app/admin/assignment-types/at-1/modules/mod-1'
        ),
        params: { id: 'at-1', moduleId: 'mod-1' },
        context: {} as never,
      } as never)
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('admin assignment module action', () => {
  beforeEach(() => {
    requireAdmin.mockReset();
    requireMutableRequest.mockReset();
    prisma.assignmentModule.update.mockReset();

    requireAdmin.mockResolvedValue(undefined);
  });

  test('saves a module when self-guided is left unchecked', async () => {
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Draft Thesis');
    form.set('description', 'Work on the thesis.');

    await action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        {
          method: 'POST',
          body: form,
        }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    expect(prisma.assignmentModule.update).toHaveBeenCalledWith({
      where: { id: 'mod-1' },
      data: {
        title: 'Draft Thesis',
        description: 'Work on the thesis.',
        isSelfGuided: false,
        tutorInstructions: null,
      },
    });
  });

  test('updates module-level rubric relationships', async () => {
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Draft Thesis');
    form.set('description', 'Work on the thesis.');
    form.set('isSelfGuided', 'on');
    form.set('tutorInstructions', 'Coach thesis revision.');
    form.set(
      'rubricAlignmentJson',
      JSON.stringify({
        thesis_and_content: 'primary',
        organization_and_structure: 'supporting',
        grammar_and_mechanics: 'not-applicable',
      })
    );

    await action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        {
          method: 'POST',
          body: form,
        }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    expect(prisma.assignmentModule.update).toHaveBeenCalledWith({
      where: { id: 'mod-1' },
      data: {
        title: 'Draft Thesis',
        description: 'Work on the thesis.',
        isSelfGuided: true,
        tutorInstructions: 'Coach thesis revision.',
        rubricAlignmentJson: {
          thesis_and_content: 'primary',
          organization_and_structure: 'supporting',
          grammar_and_mechanics: 'not-applicable',
        },
      },
    });
  });

  test('writes per-variant tutor instructions when the form carries them', async () => {
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Pre-Writing');
    form.set('tutorInstructionsVariantKeys', 'dbq,leq');
    form.set('tutorInstructionsVariant.dbq', 'DBQ section guidance.');
    form.set('tutorInstructionsVariant.leq', 'LEQ section guidance.');

    await action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        { method: 'POST', body: form }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect(updateData.tutorInstructionsVariantsJson).toEqual({
      dbq: 'DBQ section guidance.',
      leq: 'LEQ section guidance.',
    });
  });

  test('a cleared variant box is dropped so the authored default returns', async () => {
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Pre-Writing');
    form.set('tutorInstructionsVariantKeys', 'dbq,leq');
    form.set('tutorInstructionsVariant.dbq', 'Edited DBQ guidance.');
    form.set('tutorInstructionsVariant.leq', '   ');

    await action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        { method: 'POST', body: form }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect(updateData.tutorInstructionsVariantsJson).toEqual({
      dbq: 'Edited DBQ guidance.',
    });
  });

  test('a form without variant fields leaves the stored variants untouched', async () => {
    // Non-variant assignment types never render the variant editor; their
    // submissions must not blank a column they do not know about.
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Draft Thesis');

    await action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        { method: 'POST', body: form }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect('tutorInstructionsVariantsJson' in updateData).toBe(false);
  });

  async function submitModuleForm(fields: Record<string, string>) {
    const form = new FormData();
    form.set('intent', 'updateModule');
    form.set('title', 'Draft Thesis');
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return action({
      request: new Request(
        'https://example.test/app/admin/assignment-types/at-1/modules/mod-1',
        { method: 'POST', body: form }
      ),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {} as never,
    } as never);
  }

  test('saves the How to Teach It lesson and tutorial links, trimmed', async () => {
    await submitModuleForm({
      lessonUrl: ' /app/lesson-planner/library ',
      tutorialVideoUrl: 'https://youtu.be/abc',
    });

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect(updateData.lessonUrl).toBe('/app/lesson-planner/library');
    expect(updateData.tutorialVideoUrl).toBe('https://youtu.be/abc');
  });

  test('a cleared link box clears that link', async () => {
    // Whitespace, not '': happy-dom (registered globally by component tests in
    // the same bun run) drops empty-string FormData entries in transit.
    await submitModuleForm({ lessonUrl: ' ', tutorialVideoUrl: '  ' });

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect(updateData.lessonUrl).toBeNull();
    expect(updateData.tutorialVideoUrl).toBeNull();
  });

  test('a form without link fields leaves the stored links untouched', async () => {
    await submitModuleForm({});

    const updateData = prisma.assignmentModule.update.mock.calls[0][0].data;
    expect('lessonUrl' in updateData).toBe(false);
    expect('tutorialVideoUrl' in updateData).toBe(false);
  });

  test('rejects a link that is not https or an in-app path', async () => {
    await submitModuleForm({ tutorialVideoUrl: 'javascript:alert(1)' });

    expect(prisma.assignmentModule.update).not.toHaveBeenCalled();
  });
});

for (const intent of ['createInstruction', 'updateInstruction']) {
  test(`${intent} persists the answer key and maps the legacy next-button field`, async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({
      intent,
      instructionId: 'step-1',
      title: 'Step',
      prompt: 'Write',
      answerKey: 'Model answer',
      nextInstructionBtnLabel: '  Continue  ',
    }))
      form.set(key, value);
    await action({
      request: new Request('https://example.test/admin', {
        method: 'POST',
        body: form,
      }),
      params: { id: 'at-1', moduleId: 'mod-1' },
      context: {},
    } as never);
    const mutation =
      intent === 'createInstruction'
        ? prisma.assignmentModuleInstruction.create
        : prisma.assignmentModuleInstruction.update;
    expect(mutation).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          answerKey: 'Model answer',
          nextButtonLabel: 'Continue',
        }),
      })
    );
  });
}
test('admin loader returns saved step editor fields', async () => {
  requireAdmin.mockResolvedValue(undefined);
  prisma.assignmentType.findUnique.mockResolvedValue({
    id: 'at-1',
    title: 'Essay',
    rubric: null,
  });
  prisma.assignmentModule.findFirst.mockResolvedValue({
    id: 'mod-1',
    instructions: [
      { id: 'step-1', answerKey: 'Saved key', nextButtonLabel: 'Saved label' },
    ],
  });
  const res = await loader({
    request: new Request('https://example.test/admin'),
    params: { id: 'at-1', moduleId: 'mod-1' },
    context: {},
  } as never);
  expect(res.data.module.instructions[0]).toMatchObject({
    answerKey: 'Saved key',
    nextButtonLabel: 'Saved label',
  });
});
