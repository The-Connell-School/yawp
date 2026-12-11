import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  class: {
    findMany: mock(),
    findFirst: mock(),
  },
  assignmentType: {
    findFirst: mock(),
  },
  organizationAssignmentType: {
    findMany: mock(),
  },
  school: {
    findMany: mock(),
  },
  orgMembership: {
    findMany: mock(),
  },
  apHistoryPromptLibraryEntry: {
    findFirst: mock(),
  },
  classAssignment: {
    findMany: mock(),
  },
  setting: {
    findUnique: mock(),
  },
};

const requireUserId = mock();
const requireMembership = mock();
const createAssignmentDeployedToClasses = mock();
const isAssignmentTypeAvailableForEveryScope = mock();
const uploadAssignmentPromptAttachment = mock();
const deleteAssignmentPromptAttachment = mock();
const saveAssignmentForReuse = mock();
const autoArrangeNewAssignment = mock();
class AssignmentPromptAttachmentError extends Error {}
const actualAssignmentPromptAttachment =
  await import('~/domain/assignments/assignment-prompt-attachment.server');
// bun's module mocks are global to the test run and mock.restore() does not
// undo mock.module — restore from the pristine copy test-preload.ts captured
// before any file could mock.module() this path (see comment there).
const actualAssignmentTypeAccess =
  globalThis.__realModules['~/utils/assignment-type-access.server'];
const actualTeachingApproval = await import(
  '~/domain/free-tier/teaching-approval-required.server'
);
const guardTeachingFormAction = mock<
  typeof actualTeachingApproval.guardTeachingFormAction
>();

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/domain/free-tier/teaching-approval-required.server', () => ({
  ...actualTeachingApproval,
  guardTeachingFormAction,
}));
mock.module('~/utils/auth.server', () => ({
  requireUserId,
  requireMembership,
}));
mock.module('~/utils/assignment-deployment.server', () => ({
  createAssignmentDeployedToClasses,
}));
mock.module('~/domain/collaboration/auto-arrange.server', () => ({
  autoArrangeNewAssignment,
}));
mock.module('~/utils/assignment-type-access.server', () => ({
  ...actualAssignmentTypeAccess,
  isAssignmentTypeAvailableForEveryScope,
}));
mock.module('~/domain/assignments/assignment-prompt-attachment.server', () => ({
  ...actualAssignmentPromptAttachment,
  AssignmentPromptAttachmentError,
  assignmentPromptAttachmentRequestTooLarge: () => false,
  deleteAssignmentPromptAttachment,
  uploadAssignmentPromptAttachment,
}));

mock.module('~/domain/assignments/saved-assignments.server', () => ({
  SAVED_ASSIGNMENTS_ENABLED: true,
  saveAssignmentForReuse,
}));

const TEST_PACKET = {
  version: 1 as const,
  libraryEntryId: 'test-packet',
  title: 'Test packet',
  introduction: 'Many towns are debating an issue.',
  task: 'Write an essay that develops your position on the issue.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Agency report',
      introLine: 'The following is excerpted from a federal report.',
      citation: 'A federal agency, 2024.',
      mediaType: 'text' as const,
      body: 'Report text.',
      origin: 'public-domain' as const,
    },
  ],
};
mock.module('~/domain/source-packets/ap-lang-synthesis/packets', () => ({
  AP_LANG_SYNTHESIS_PACKETS: [TEST_PACKET],
}));

const { data: dataResponse } = await import('react-router');
const { action } = await import('./route');
const {
  BASIC_EXIT_TICKET_PROMPT,
  EXIT_TICKET_ASSIGNMENT_TYPE_KIND,
  EXIT_TICKET_CONFIG_SCHEMA_VERSION,
  EXIT_TICKET_ELABORATION_NOTE,
} = await import('~/domain/assignment-types/exit-ticket');

afterAll(() => {
  mock.restore();
  mock.module(
    '~/utils/assignment-type-access.server',
    () => actualAssignmentTypeAccess
  );
});

function requestFor(body: Record<string, string | string[]>) {
  const form = new FormData();
  const payload = { title: 'Test Assignment', ...body };
  for (const [key, value] of Object.entries(payload)) {
    if (Array.isArray(value)) {
      for (const item of value) form.append(key, item);
    } else {
      form.append(key, value);
    }
  }
  return new Request('https://example.com/api/assignments/create', {
    method: 'POST',
    body: form,
  });
}

async function readBody(response: any) {
  return typeof response.json === 'function' ? response.json() : response.data;
}

function responseStatus(response: any) {
  return response.status ?? response.init?.status;
}

function mockAssignmentTypeAvailable({
  id = 'at-1',
  systemKey = 'generic_essay',
  kind = null as string | null,
  collaborationSupported = false,
} = {}) {
  prisma.assignmentType.findFirst.mockResolvedValue({
    id,
    systemKey,
    kind,
    rubric: null,
    collaborationSupported,
  });
}

describe('api.assignments.create', () => {
  beforeEach(() => {
    prisma.class.findMany.mockReset();
    prisma.class.findFirst.mockReset().mockResolvedValue(null);
    prisma.assignmentType.findFirst.mockReset();
    prisma.organizationAssignmentType.findMany.mockReset();
    prisma.school.findMany.mockReset();
    prisma.orgMembership.findMany.mockReset();
    prisma.apHistoryPromptLibraryEntry.findFirst.mockReset();
    createAssignmentDeployedToClasses.mockReset();
    prisma.setting.findUnique.mockReset().mockResolvedValue(null);
    isAssignmentTypeAvailableForEveryScope.mockReset();
    uploadAssignmentPromptAttachment.mockReset();
    deleteAssignmentPromptAttachment.mockReset().mockResolvedValue(undefined);
    saveAssignmentForReuse.mockReset().mockResolvedValue({ id: 'saved-1' });
    autoArrangeNewAssignment
      .mockReset()
      .mockResolvedValue({ arranged: 1, failed: 0 });
    prisma.classAssignment.findMany
      .mockReset()
      .mockResolvedValue([{ id: 'ca-1', classId: 'class-1' }]);
    requireUserId.mockReset();
    requireMembership.mockReset();
    guardTeachingFormAction.mockReset().mockResolvedValue(null);

    requireUserId.mockResolvedValue('user-1');
    requireMembership.mockResolvedValue({
      id: 'teacher-1',
      role: 'TEACHER',
      organization: { id: 'org-1', name: 'Org' },
    });
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
      { id: 'class-2', school: { id: 'school-2', organizationId: 'org-1' } },
    ]);
    prisma.organizationAssignmentType.findMany.mockResolvedValue([
      { organizationId: 'org-1', assignmentTypeId: 'at-1' },
      { organizationId: 'org-1', assignmentTypeId: 'ap-type-1' },
    ]);
    prisma.school.findMany.mockResolvedValue([]);
    prisma.orgMembership.findMany.mockResolvedValue([]);
    mockAssignmentTypeAvailable();
    isAssignmentTypeAvailableForEveryScope.mockResolvedValue(true);
    prisma.apHistoryPromptLibraryEntry.findFirst.mockResolvedValue(null);
    createAssignmentDeployedToClasses.mockResolvedValue({ id: 'assignment-1' });
    uploadAssignmentPromptAttachment.mockResolvedValue({
      promptAttachmentKey: 'assignment-prompts/file-id/assignment.pdf',
      promptAttachmentName: 'assignment.pdf',
      promptAttachmentSize: 4,
    });
  });

  test('creates one standardized assignment per selected teacher-owned class', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(body.assignmentId).toBe('assignment-1');
    expect(prisma.class.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ['class-1', 'class-2'] },
          teachers: { some: { id: 'teacher-1' } },
          isArchived: false,
        }),
      })
    );
    expect(prisma.assignmentType.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'at-1',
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
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        assignmentTypeId: 'at-1',
        title: 'Essay',
        prompt: 'Write the essay.',
        submitForGrade: true,
        pointValue: 100,
        gradingAssistantStrictnessLevel: 'beginner',
      }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('stores a PDF attachment for assignments created across classes', async () => {
    const form = new FormData();
    form.set('intent', 'create-assignment');
    form.set('assignmentTypeId', 'at-1');
    form.append('classIds', 'class-1');
    form.append('classIds', 'class-2');
    form.set('prompt', 'Reference the attached assignment.');
    form.set('title', 'Attached assignment');
    form.set(
      'promptAttachment',
      new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'assignment.pdf', {
        type: 'application/pdf',
      })
    );

    const response = await action({
      request: new Request('https://example.com/api/assignments/create', {
        method: 'POST',
        body: form,
      }),
      params: {},
    } as any);

    expect((await readBody(response)).success).toBe(true);
    expect(uploadAssignmentPromptAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'assignment.pdf' })
    );
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        promptAttachmentKey: 'assignment-prompts/file-id/assignment.pdf',
        promptAttachmentName: 'assignment.pdf',
        promptAttachmentSize: 4,
      }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('persists the selected grading assistant strictness level on created assignments', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
        gradingAssistantStrictnessLevel: 'advanced',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        gradingAssistantStrictnessLevel: 'advanced',
      }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('defaults assignment grading assistant strictness to beginner', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        gradingAssistantStrictnessLevel: 'beginner',
      }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('rejects invalid grading assistant strictness levels', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1'],
        prompt: 'Write the essay.',
        gradingAssistantStrictnessLevel: 'punitive',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(responseStatus(response)).toBe(400);
    expect(body).toMatchObject({
      success: false,
      message: 'Grading assistant strictness level is invalid.',
    });
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('defaults the tutor to enabled when not specified (preserves current behavior)', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({ tutorEnabled: true }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('disables the tutor when the toggle is turned off', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
        tutorEnabled: 'false',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({ tutorEnabled: false }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  /**
   * Daily Pages paragraph type and writing time were removed (never
   * released). Anything sent for either is ignored, never rejected, so a form
   * opened before the release still saves; nothing is written for either.
   */
  describe('without writing conditions', () => {
    function createWith(fields: Record<string, string>) {
      return action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Quote the line where the argument turns.',
          title: 'Daily Pages',
          ...fields,
        }),
        params: {},
      } as any);
    }

    function createdData() {
      return (createAssignmentDeployedToClasses.mock.calls[0]?.[0] as any)?.data;
    }

    test('writes neither a paragraph type nor a writing time', async () => {
      mockAssignmentTypeAvailable({ kind: 'daily_pages' });

      const body = await readBody(await createWith({}));

      expect(body).toMatchObject({ success: true });
      expect(createdData()).not.toHaveProperty('paragraphMode');
      expect(createdData()).not.toHaveProperty('writingTimeMinutes');
    });

    test('ignores a paragraph type and a writing time sent anyway', async () => {
      mockAssignmentTypeAvailable({ kind: 'daily_pages' });

      const body = await readBody(
        await createWith({ paragraphMode: 'analyze', writingTimeMinutes: '10' })
      );

      expect(body).toMatchObject({ success: true });
      expect(createdData()).not.toHaveProperty('paragraphMode');
      expect(createdData()).not.toHaveProperty('writingTimeMinutes');
    });

    test('does not reject values it ignores, however malformed', async () => {
      mockAssignmentTypeAvailable({ kind: 'daily_pages' });

      const response = await createWith({
        paragraphMode: 'argue',
        writingTimeMinutes: 'ten',
      });

      expect(responseStatus(response)).not.toBe(400);
      expect(createdData()).not.toHaveProperty('paragraphMode');
      expect(createdData()).not.toHaveProperty('writingTimeMinutes');
    });

    test('never reads the removed flag', async () => {
      mockAssignmentTypeAvailable({ kind: 'daily_pages' });
      await createWith({});
      expect(prisma.setting.findUnique).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: { name: 'feature_flag.daily_pages_paragraph_type_and_writing_time' },
        })
      );
    });
  });

  test('rejects an invalid tutor toggle value', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1'],
        prompt: 'Write the essay.',
        tutorEnabled: 'maybe',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(responseStatus(response)).toBe(400);
    expect(body).toMatchObject({
      success: false,
      message: 'Tutor enabled value is invalid.',
    });
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('creates ungraded assignments without a point value', async () => {
    prisma.class.findMany.mockResolvedValueOnce([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
    ]);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1'],
        prompt: 'Write the reflection.',
        submitForGrade: 'false',
        pointValue: '',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        submitForGrade: false,
        pointValue: null,
      }),
      classIds: ['class-1'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('rejects invalid graded point values before creating assignments', async () => {
    prisma.class.findMany.mockResolvedValueOnce([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
    ]);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1'],
        prompt: 'Write the essay.',
        submitForGrade: 'true',
        pointValue: '1001',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(400);
    expect(body.message).toBe(
      'Point value must be a positive whole number no greater than 1000.'
    );
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('rejects unowned classes', async () => {
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
    ]);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(404);
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('rejects assignment types outside the teacher scope or archived', async () => {
    isAssignmentTypeAvailableForEveryScope.mockResolvedValue(false);
    prisma.assignmentType.findFirst.mockResolvedValue(null);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-forbidden',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(400);
    expect(prisma.assignmentType.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'at-forbidden',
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
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('creates AP History assignments from a curated library entry snapshot', async () => {
    const libraryEntry = {
      externalKey: 'apush-dbq-new-deal-federal-power',
      course: 'apush',
      essayType: 'dbq',
      title: 'New Deal and Federal Power DBQ',
      prompt:
        'Evaluate the extent to which the New Deal changed the role of the federal government.',
      period: '1932-1980',
      periodNumber: 7,
      reasoningSkill: 'causation',
      defaultTimeMode: 'untimed',
      defaultDurationMinutes: 60,
      sources: [
        {
          externalKey: 'apush-dbq-new-deal-federal-power-doc-1',
          position: 1,
          title: 'Document 1',
          attribution: 'Franklin D. Roosevelt, fireside chat, 1933',
          body: 'The only thing we have to fear is fear itself.',
          caption: 'FDR addresses the banking crisis.',
          mediaType: 'text',
          imageUrl: null,
          imageAlt: null,
          provenanceUrl: 'https://example.test/doc-1',
        },
      ],
    };
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });
    prisma.apHistoryPromptLibraryEntry.findFirst.mockResolvedValue(
      libraryEntry
    );

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1', 'class-2'],
        title: 'Unit 7 DBQ',
        apHistoryLibraryEntryId: 'apush-dbq-new-deal-federal-power',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(body.assignmentId).toBe('assignment-1');
    expect(prisma.apHistoryPromptLibraryEntry.findFirst).toHaveBeenCalledWith({
      where: {
        assignmentTypeId: 'ap-type-1',
        externalKey: 'apush-dbq-new-deal-federal-power',
        archivedAt: null,
      },
      include: {
        sources: {
          orderBy: { position: 'asc' },
          select: {
            externalKey: true,
            position: true,
            title: true,
            attribution: true,
            body: true,
            caption: true,
            mediaType: true,
            imageUrl: true,
            imageAlt: true,
            provenanceUrl: true,
          },
        },
      },
    });
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        assignmentTypeId: 'ap-type-1',
        title: 'Unit 7 DBQ',
        prompt: libraryEntry.prompt,
        apHistorySnapshot: expect.objectContaining({
          schemaVersion: 1,
          libraryEntryId: 'apush-dbq-new-deal-federal-power',
          essayType: 'dbq',
          sources: [
            expect.objectContaining({
              body: 'The only thing we have to fear is fear itself.',
            }),
          ],
        }),
        gradingAssistantStrictnessLevel: 'beginner',
      }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('AP History creation records optional post and due dates on deployment', async () => {
    const libraryEntry = {
      externalKey: 'apush-dbq-civil-war-reconstruction',
      course: 'apush',
      essayType: 'dbq',
      title: 'Civil War & Reconstruction',
      prompt: 'Evaluate the extent to which the Civil War and Reconstruction changed...',
      period: '1861-1877',
      periodNumber: 5,
      reasoningSkill: 'causation',
      defaultTimeMode: 'untimed',
      defaultDurationMinutes: 60,
      sources: [],
    };
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });
    prisma.apHistoryPromptLibraryEntry.findFirst.mockResolvedValue(libraryEntry);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1', 'class-2'],
        apHistoryLibraryEntryId: 'apush-dbq-civil-war-reconstruction',
        postAt: '2026-10-01',
        dueAt: '2026-10-15',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith(
      expect.objectContaining({
        classIds: ['class-1', 'class-2'],
        deployment: {
          postAt: new Date('2026-10-01'),
          dueAt: new Date('2026-10-15'),
        },
      })
    );
  });

  test('carries the tutor toggle through the AP History creation path', async () => {
    const libraryEntry = {
      externalKey: 'apush-dbq-new-deal-federal-power',
      course: 'apush',
      essayType: 'dbq',
      title: 'New Deal and Federal Power DBQ',
      prompt:
        'Evaluate the extent to which the New Deal changed the role of the federal government.',
      period: '1932-1980',
      periodNumber: 7,
      reasoningSkill: 'causation',
      defaultTimeMode: 'untimed',
      defaultDurationMinutes: 60,
      sources: [],
    };
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });
    prisma.apHistoryPromptLibraryEntry.findFirst.mockResolvedValue(
      libraryEntry
    );

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1', 'class-2'],
        title: 'Unit 7 DBQ',
        apHistoryLibraryEntryId: 'apush-dbq-new-deal-federal-power',
        tutorEnabled: 'false',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({ tutorEnabled: false }),
      classIds: ['class-1', 'class-2'],
      deployment: { postAt: null, dueAt: null },
    });
  });

  test('creates a custom AP History DBQ from teacher-authored input', async () => {
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
    ]);
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1'],
        apHistoryMode: 'custom',
        title: 'My Custom DBQ',
        essayType: 'dbq',
        prompt: 'Evaluate the causes of the Civil War.',
        period: 'Period 5: 1844–1877',
        periodNumber: '5',
        reasoningSkill: 'causation',
        timeMode: 'untimed',
        durationMinutes: '60',
        apHistorySourcesJson: JSON.stringify([
          {
            position: 1,
            title: 'Doc 1',
            attribution: 'Lincoln, 1861',
            body: 'A house divided against itself cannot stand.',
          },
        ]),
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(body.assignmentId).toBe('assignment-1');
    expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith({
      data: expect.objectContaining({
        assignmentTypeId: 'ap-type-1',
        title: 'My Custom DBQ',
        apHistorySnapshot: expect.objectContaining({
          schemaVersion: 1,
          essayType: 'dbq',
          rubric: { rubricId: 'ap-history-dbq-2026', totalPoints: 7 },
          sources: [
            expect.objectContaining({
              body: 'A house divided against itself cannot stand.',
            }),
          ],
        }),
      }),
      classIds: ['class-1'],
    });
  });

  test('rejects a custom AP History DBQ with no sources', async () => {
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
    ]);
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1'],
        apHistoryMode: 'custom',
        essayType: 'dbq',
        prompt: 'Prompt without sources.',
        period: 'Period 5',
        periodNumber: '5',
        reasoningSkill: 'causation',
        timeMode: 'untimed',
        durationMinutes: '60',
        apHistorySourcesJson: '[]',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(400);
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('rejects AP History assignment creation without a library entry id', async () => {
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { organizationId: 'org-1' } },
    ]);
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1'],
        title: 'Unit 7 DBQ',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(400);
    expect(body.message).toBe('AP History library entry is required.');
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });

  test('rejects unavailable AP History library entries', async () => {
    prisma.class.findMany.mockResolvedValue([
      { id: 'class-1', school: { organizationId: 'org-1' } },
    ]);
    mockAssignmentTypeAvailable({
      id: 'ap-type-1',
      systemKey: 'ap_history_essay',
    });
    prisma.apHistoryPromptLibraryEntry.findFirst.mockResolvedValue(null);

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'ap-type-1',
        classIds: ['class-1'],
        title: 'Unit 7 DBQ',
        apHistoryLibraryEntryId: 'apush-dbq-new-deal-federal-power',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(false);
    expect(responseStatus(response)).toBe(400);
    expect(body.message).toBe('AP History library entry is unavailable.');
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });
  test('keeps the assignment for reuse when the teacher asked it to be saved', async () => {
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
        submitForGrade: 'true',
        pointValue: '50',
        tutorEnabled: 'false',
        saveForReuse: 'true',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(saveAssignmentForReuse).toHaveBeenCalledWith({
      membershipId: 'teacher-1',
      assignmentTypeId: 'at-1',
      title: 'Essay',
      prompt: 'Write the essay.',
      submitForGrade: true,
      pointValue: 50,
      gradingAssistantStrictnessLevel: 'beginner',
      tutorEnabled: false,
      // Saved alongside the rest of the configuration so reusing this assignment
      // preserves the setting. Solo here because the fixture organization is not
      // in the collaborative-drafts rollout.
      collaborationEnabled: false,
      collaborationGroupMode: 'teacher',
      collaborationGroupSize: null,
    });
  });

  test('does not keep the assignment when the teacher did not ask', async () => {
    await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
      }),
      params: {},
    } as any);

    expect(saveAssignmentForReuse).not.toHaveBeenCalled();
  });

  test('still reports the assignment created when keeping it fails', async () => {
    // The classes already have the assignment by then; a failed save must not
    // read as a failed creation.
    saveAssignmentForReuse.mockRejectedValue(new Error('nope'));

    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1', 'class-2'],
        prompt: 'Write the essay.',
        title: 'Essay',
        saveForReuse: 'true',
      }),
      params: {},
    } as any);

    const body = await readBody(response);
    expect(body.success).toBe(true);
    expect(body.message).toBe(
      'Assignment created and applied to classes, but it could not be saved for reuse.'
    );
  });
  describe('collaborative drafts', () => {
    const singleClass = () => {
      prisma.class.findMany.mockResolvedValue([
        { id: 'class-1', school: { id: 'school-1', organizationId: 'org-1' } },
      ]);
    };

    const createWithCollaborationPosted = (
      extra: Record<string, string | string[]> = {}
    ) =>
      action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Write the essay.',
          title: 'Essay',
          collaborationEnabled: 'true',
          collaborationGroupMode: 'teacher',
          collaborationGroupSize: '3',
          ...extra,
        }),
        params: {},
      } as any);

    test('creates a solo assignment even when the client posts collaboration on', async () => {
      singleClass();
      mockAssignmentTypeAvailable({ collaborationSupported: false });

      const body = await readBody(await createWithCollaborationPosted());

      expect(body.success).toBe(true);
      expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            collaborationEnabled: false,
            collaborationGroupMode: 'teacher',
            collaborationGroupSize: null,
          }),
        })
      );
      expect(autoArrangeNewAssignment).not.toHaveBeenCalled();
      expect(body.nextStep).toBeNull();
      expect(body.message).toBe('Assignment created and applied to classes.');
    });

    test('creates a solo assignment when the form omits collaboration fields', async () => {
      singleClass();
      mockAssignmentTypeAvailable({ collaborationSupported: true });

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Write the essay.',
          title: 'Essay',
        }),
        params: {},
      } as any);

      expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ collaborationEnabled: false }),
        })
      );
      expect(autoArrangeNewAssignment).not.toHaveBeenCalled();
    });

    test('rejects an invalid group size before touching the database', async () => {
      singleClass();
      mockAssignmentTypeAvailable();
      createAssignmentDeployedToClasses.mockClear();

      const response = await createWithCollaborationPosted({
        collaborationGroupSize: '99',
      });
      const body = await readBody(response);

      expect(responseStatus(response)).toBe(400);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Group size must be between 2 and 8 students.');
      expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
    });
  });

  describe('exit tickets', () => {
    function mockExitTicketType() {
      mockAssignmentTypeAvailable({
        systemKey: null as any,
        kind: EXIT_TICKET_ASSIGNMENT_TYPE_KIND,
      });
    }

    test('composes the standard prompt for a basic exit ticket', async () => {
      mockExitTicketType();

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'basic',
          title: 'Exit ticket: Tuesday',
        }),
        params: {},
      } as any);

      const body = await readBody(response);
      expect(body.success).toBe(true);

      const data = createAssignmentDeployedToClasses.mock.calls[0][0].data;
      expect(data.prompt).toInclude(BASIC_EXIT_TICKET_PROMPT);
      expect(data.prompt).toInclude(EXIT_TICKET_ELABORATION_NOTE);
      expect(data.exitTicketConfigJson).toEqual({
        schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
        mode: 'basic',
      });
    });

    test('always grades a quick-builder exit ticket in bands', async () => {
      mockExitTicketType();

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketKind: 'reflection',
          exitTicketMode: 'basic',
          exitTicketGradingBasis: 'completion',
          submitForGrade: 'true',
          pointValue: '10',
          // A stale or hand-made post cannot turn steps back on.
          gradingMode: 'step',
        }),
        params: {},
      } as any);

      const data = createAssignmentDeployedToClasses.mock.calls.at(-1)![0].data;
      expect(data.gradingMode).toBe('bands');
    });

    // Steps grading is gone (#410) along with the original builder, so a post
    // without the quick builder's fields that still asks for steps lands on
    // bands too.
    test('lands a post without the quick builder fields on bands', async () => {
      mockExitTicketType();

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'basic',
          submitForGrade: 'true',
          pointValue: '10',
          gradingMode: 'step',
        }),
        params: {},
      } as any);

      const data = createAssignmentDeployedToClasses.mock.calls.at(-1)![0].data;
      expect(data.gradingMode).toBe('bands');
    });

    test('composes the focused prompt for a specific exit ticket', async () => {
      mockExitTicketType();

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'specific',
          exitTicketFocus: 'ask-question',
          exitTicketAnswerType: 'subjective',
          exitTicketTopic: 'balancing chemical equations',
        }),
        params: {},
      } as any);

      const body = await readBody(response);
      expect(body.success).toBe(true);

      const data = createAssignmentDeployedToClasses.mock.calls[0][0].data;
      expect(data.prompt).toInclude('balancing chemical equations');
      expect(data.prompt).not.toInclude(BASIC_EXIT_TICKET_PROMPT);
      expect(data.exitTicketConfigJson).toEqual({
        schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
        mode: 'specific',
        focus: 'ask-question',
        answerType: 'subjective',
        topic: 'balancing chemical equations',
      });
    });

    test('an exit ticket needs no posted prompt', async () => {
      // Every other type rejects a blank prompt. An exit ticket has no prompt
      // field at all, so the same request must succeed here.
      mockExitTicketType();

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'basic',
        }),
        params: {},
      } as any);

      expect((await readBody(response)).success).toBe(true);
    });

    test('never lets a posted prompt become what students read', async () => {
      mockExitTicketType();

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'basic',
          prompt: 'Write about whatever you feel like.',
        }),
        params: {},
      } as any);

      const data = createAssignmentDeployedToClasses.mock.calls[0][0].data;
      expect(data.prompt).not.toInclude('whatever you feel like');
      expect(data.prompt).toInclude(BASIC_EXIT_TICKET_PROMPT);
    });

    test('refuses a specific exit ticket with nothing to be specific about', async () => {
      mockExitTicketType();

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          exitTicketMode: 'specific',
          exitTicketFocus: 'explain-concept',
        }),
        params: {},
      } as any);

      const body = await readBody(response);
      expect(body.success).toBe(false);
      expect(responseStatus(response)).toBe(400);
      expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
    });

    test('leaves every other assignment type alone', async () => {
      // The exit ticket fields are ignored for a type that is not one, and no
      // config is written, so nothing existing gains a column value.
      mockAssignmentTypeAvailable();

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Write the essay.',
          exitTicketMode: 'specific',
          exitTicketFocus: 'explain-concept',
          exitTicketTopic: 'mitosis',
        }),
        params: {},
      } as any);

      const data = createAssignmentDeployedToClasses.mock.calls[0][0].data;
      expect(data.prompt).toBe('Write the essay.');
      expect(data.exitTicketConfigJson).toBeUndefined();
    });
  });

  describe('free classroom assignment quotas', () => {
    beforeEach(() => {
      requireMembership.mockResolvedValue({
        id: 'teacher-1',
        role: 'TEACHER',
        organization: { id: 'org-free', name: 'Free Org', plan: 'FREE_CLASSROOM' },
      });
      prisma.class.findMany.mockResolvedValue([
        {
          id: 'class-1',
          school: { id: 'school-1', organizationId: 'org-free' },
        },
      ]);
      mockAssignmentTypeAvailable({ kind: 'class_starter' });
    });

    test('creates through the shared deployment helper for a free classroom org', async () => {
      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Start class.',
          title: 'Starter',
        }),
        params: {},
      } as any);

      expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith(
        expect.objectContaining({
          classIds: ['class-1'],
          data: expect.objectContaining({ assignmentTypeId: 'at-1' }),
        })
      );
    });

    test('returns 403 when the bundle quota is exhausted', async () => {
      const { FreeClassroomAssignmentQuotaError } = await import(
        '~/utils/assignment-quota.server'
      );
      createAssignmentDeployedToClasses.mockRejectedValue(
        new FreeClassroomAssignmentQuotaError(
          "You've used all 12 free Class Starters.",
          'quota_exhausted',
          'class_starter'
        )
      );

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Start class.',
          title: 'Starter',
        }),
        params: {},
      } as any);
      const body = await readBody(response);

      expect(responseStatus(response)).toBe(403);
      expect(body.success).toBe(false);
      expect(body.message).toMatch(/used all 12 free Class Starters/i);
    });

    test('redacts sensitive substrings in quota error messages', async () => {
      const { FreeClassroomAssignmentQuotaError } = await import(
        '~/utils/assignment-quota.server'
      );
      createAssignmentDeployedToClasses.mockRejectedValue(
        new FreeClassroomAssignmentQuotaError(
          "You've used all 12 free Class Starters. token=SECRET-TOKEN",
          'quota_exhausted',
          'class_starter',
        ),
      );

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Start class.',
          title: 'Starter',
        }),
        params: {},
      } as any);
      const body = await readBody(response);
      const serialized = JSON.stringify(body);

      expect(responseStatus(response)).toBe(403);
      expect(serialized).not.toContain('SECRET-TOKEN');
      expect(body.message).toMatch(/used all 12 free Class Starters/i);
    });

    test('returns stable copy when deployment fails unexpectedly', async () => {
      const sensitive =
        'Invalid `prisma.user.findMany()` token=SECRET-TOKEN teacher@school.edu';
      createAssignmentDeployedToClasses.mockRejectedValue(new Error(sensitive));

      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Start class.',
          title: 'Starter',
        }),
        params: {},
      } as any);
      const body = await readBody(response);
      const serialized = JSON.stringify(body);

      expect(responseStatus(response)).toBe(500);
      expect(serialized).not.toContain('SECRET-TOKEN');
      expect(body.message).toBe(
        'Could not create the assignment. Please try again.'
      );
    });

    test('does not pass quota options for a school org', async () => {
      requireMembership.mockResolvedValue({
        id: 'teacher-1',
        role: 'TEACHER',
        organization: { id: 'org-1', name: 'School Org', plan: 'SCHOOL' },
      });
      mockAssignmentTypeAvailable({ kind: 'class_starter' });

      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1'],
          prompt: 'Start class.',
          title: 'Starter',
        }),
        params: {},
      } as any);

      expect(createAssignmentDeployedToClasses).toHaveBeenCalledWith(
        expect.not.objectContaining({
          quotaOrganization: expect.anything(),
        })
      );
    });
  });

  describe('source packets (AP Lang Synthesis)', () => {
    function sourcePacketsFlag(on: boolean) {
      prisma.setting.findUnique.mockImplementation(async ({ where }: any) =>
        on && where?.name === 'feature_flag.source_packets'
          ? { value: JSON.stringify({ mode: 'everyone', orgIds: [] }) }
          : null
      );
    }

    beforeEach(() => {
      mockAssignmentTypeAvailable({ kind: 'ap_lang_synthesis' });
    });

    test('copies the chosen packet onto the assignment', async () => {
      sourcePacketsFlag(true);
      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'The prompt the teacher saw.',
          sourcePacketEntryId: 'test-packet',
        }),
        params: {},
      } as any);
      expect((await readBody(response)).success).toBe(true);
      const { data } = createAssignmentDeployedToClasses.mock.calls[0][0];
      expect(data.sourcePacket).toEqual(TEST_PACKET);
      expect(data.prompt).toBe('The prompt the teacher saw.');
    });

    test('writes the packet prompt when none was posted', async () => {
      sourcePacketsFlag(true);
      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: '',
          sourcePacketEntryId: 'test-packet',
        }),
        params: {},
      } as any);
      const { data } = createAssignmentDeployedToClasses.mock.calls[0][0];
      expect(data.prompt).toContain(TEST_PACKET.task);
      // A one-source packet is a passage: it is named, not lettered.
      expect(data.prompt).toContain('Passage: Agency report');
    });

    test('grades at one standard level, whatever level was posted', async () => {
      sourcePacketsFlag(true);
      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
          gradingAssistantStrictnessLevel: 'beginner',
          sourcePacketEntryId: 'test-packet',
        }),
        params: {},
      } as any);
      const { data } = createAssignmentDeployedToClasses.mock.calls[0][0];
      expect(data.gradingAssistantStrictnessLevel).toBe('intermediate');
    });

    test.each(['ap_lang_rhetorical_analysis', 'ap_lang_argument'])(
      '%s also grades at one standard level',
      async (kind) => {
        mockAssignmentTypeAvailable({ kind });
        await action({
          request: requestFor({
            intent: 'create-assignment',
            assignmentTypeId: 'at-1',
            classIds: ['class-1', 'class-2'],
            prompt: 'Prompt.',
            gradingAssistantStrictnessLevel: 'advanced',
          }),
          params: {},
        } as any);
        const { data } = createAssignmentDeployedToClasses.mock.calls[0][0];
        expect(data.gradingAssistantStrictnessLevel).toBe('intermediate');
      }
    );

    test('AP Lang: Score my Essay is on unless the teacher turns it off', async () => {
      mockAssignmentTypeAvailable({ kind: 'ap_lang_argument' });
      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
        }),
        params: {},
      } as any);
      expect(createAssignmentDeployedToClasses.mock.calls[0][0].data.scoreStepEnabled).toBe(true);

      mockAssignmentTypeAvailable({ kind: 'ap_lang_argument' });
      await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
          scoreStepEnabled: 'false',
        }),
        params: {},
      } as any);
      expect(createAssignmentDeployedToClasses.mock.calls[1][0].data.scoreStepEnabled).toBe(false);
    });

    test('with the flag off, a posted packet is ignored and nothing new is stored', async () => {
      sourcePacketsFlag(false);
      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
          sourcePacketEntryId: 'test-packet',
        }),
        params: {},
      } as any);
      expect((await readBody(response)).success).toBe(true);
      const { data } = createAssignmentDeployedToClasses.mock.calls[0][0];
      expect('sourcePacket' in data).toBe(false);
    });

    test('an unknown packet is refused before anything is created', async () => {
      sourcePacketsFlag(true);
      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
          sourcePacketEntryId: 'not-a-packet',
        }),
        params: {},
      } as any);
      expect(responseStatus(response)).toBe(400);
      expect((await readBody(response)).message).toBe(
        'That source packet is not available for this assignment type.'
      );
      expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
    });

    test('other types never store a packet', async () => {
      sourcePacketsFlag(true);
      mockAssignmentTypeAvailable({ kind: null });
      const response = await action({
        request: requestFor({
          intent: 'create-assignment',
          assignmentTypeId: 'at-1',
          classIds: ['class-1', 'class-2'],
          prompt: 'Prompt.',
          sourcePacketEntryId: 'test-packet',
        }),
        params: {},
      } as any);
      expect(responseStatus(response)).toBe(400);
      expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
    });
  });

  test('returns approval_required without deploying when teaching is locked', async () => {
    guardTeachingFormAction.mockResolvedValue(
      dataResponse(
        {
          error: 'approval_required',
          approvalRequired: true as const,
          fields: { title: 'Locked title', prompt: 'Locked prompt' },
        },
        { status: 403 }
      )
    );
    const response = await action({
      request: requestFor({
        intent: 'create-assignment',
        assignmentTypeId: 'at-1',
        classIds: ['class-1'],
        prompt: 'Locked prompt',
        title: 'Locked title',
      }),
      params: {},
    } as any);

    expect(responseStatus(response)).toBe(403);
    const body = await readBody(response);
    expect(body).toMatchObject({
      approvalRequired: true,
      fields: { title: 'Locked title', prompt: 'Locked prompt' },
    });
    expect(createAssignmentDeployedToClasses).not.toHaveBeenCalled();
  });
});
