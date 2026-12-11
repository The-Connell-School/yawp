import { afterEach, describe, expect, mock, test } from 'bun:test';
import { data as dataResponse } from 'react-router';

const requireUserId = mock(async () => 'user-1');
const requireMembership = mock(async () => ({
  id: 'membership-1',
  role: 'TEACHER' as const,
  organization: { id: 'org-1', plan: 'FREE_CLASSROOM' as const },
}));
const isFreeTierEnabled = mock(async () => true);
const guardTeachingFormAction = mock<
  () => Promise<Awaited<ReturnType<typeof import('~/domain/free-tier/teaching-approval-required.server').guardTeachingFormAction>>>
>(async () => null);
const getAvailableAssignmentTypesForScopes = mock(async () => [
  {
    id: 'type-class-starter',
    title: 'Class Starter',
    kind: 'class_starter',
    image: null,
    rubric: { name: 'Class Starter rubric' },
  },
  {
    id: 'type-1',
    title: 'Prewriting',
    kind: 'prewriting',
    image: null,
    rubric: { name: 'Prewriting rubric' },
  },
]);
const loadSiteLicenseLockedAssignmentTiles = mock(async () => [
  { key: 'thesis-essay', label: 'Thesis-Driven Essay', imageId: null },
]);
const readFreeAccountUsage = mock(async () => ({
  classId: 'class-1',
  unlimitedFreeAssignmentTiles: true,
  assignments: [
    {
      kind: 'class_starter',
      label: 'Class Starter',
      remaining: 1,
      total: 1,
    },
    {
      kind: 'prewriting',
      label: 'Prewriting',
      remaining: 1,
      total: 1,
    },
  ],
  checklist: {
    classReady: true,
    assignmentCreated: false,
    writingSubmitted: false,
    graded: false,
  },
}));
const classAssignmentCount = mock(async () => 1);
const loadAssignmentBuilderV3Data = mock(async () => ({
  assignmentTypes: [
    {
      id: 'type-class-starter',
      title: 'Class Starter',
      kind: 'class_starter',
      rubricName: 'Class Starter rubric',
      collaborationSupported: false,
      gradesGrammar: false,
      quotaExhausted: false,
      unavailableReason: null,
    },
    {
      id: 'type-1',
      title: 'Prewriting',
      kind: 'prewriting',
      rubricName: 'Prewriting rubric',
      collaborationSupported: false,
      gradesGrammar: false,
      quotaExhausted: false,
      unavailableReason: null,
    },
  ],
  siteLicenseLockedAssignmentTiles: [],
  classes: [{ id: 'class-1', label: 'Grade 11 · Period 1' }],
}));

mock.module('~/utils/auth.server', () => ({
  requireUserId,
  requireMembership,
}));
const isFeatureFlagEnabled = mock(async () => true);
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFreeTierEnabled,
  isFeatureFlagEnabled,
}));
const isExitTicketGradingV2RolloutEnabled = mock(async () => false);
mock.module(
  '~/domain/assignment-types/exit-ticket-grading-v2-gate.server',
  () => ({ isExitTicketGradingV2RolloutEnabled })
);
mock.module('~/domain/free-tier/teaching-approval-required.server', () => ({
  guardTeachingFormAction,
}));
mock.module('~/utils/assignment-type-access.server', () => ({
  getAvailableAssignmentTypesForScopes,
}));
mock.module('~/domain/free-tier/site-license-locked-assignment-tiles.server', () => ({
  loadSiteLicenseLockedAssignmentTiles,
}));
mock.module('~/domain/free-tier/inapp-usage.server', () => ({
  readFreeAccountUsage,
}));
mock.module('~/components/assignments/assignment-builder-v3-loader.server', () => ({
  loadAssignmentBuilderV3Data,
}));
mock.module('~/utils/db.server', () => ({
  prisma: {
    class: {
      findMany: mock(async () => [
        {
          id: 'class-1',
          schoolId: 'school-1',
          grade: '11',
          period: '1',
          title: null,
          school: { name: 'Lincoln High', organizationId: 'org-1' },
        },
      ]),
      findFirst: mock(async () => ({
        id: 'class-1',
        school: { id: 'school-1', organizationId: 'org-1' },
      })),
    },
    assignmentType: {
      findFirst: mock(async () => ({
        id: 'type-class-starter',
        kind: 'class_starter',
        rubric: { name: 'Class Starter rubric' },
      })),
      findMany: mock(async () => []),
    },
    classAssignment: {
      count: classAssignmentCount,
    },
  },
}));

const {
  loader,
  FIRST_ASSIGNMENT_DEFAULT_POINT_VALUE,
  FIRST_ASSIGNMENT_DEFAULT_PROMPT,
  FIRST_ASSIGNMENT_DEFAULT_TITLE,
  FIRST_ASSIGNMENT_INTRO,
} = await import('./route');

describe('app.assignments.new route gate', () => {
  afterEach(() => {
    requireUserId.mockClear();
    requireMembership.mockClear();
    isFreeTierEnabled.mockClear();
    guardTeachingFormAction.mockClear();
    getAvailableAssignmentTypesForScopes.mockClear();
    loadSiteLicenseLockedAssignmentTiles.mockClear();
    readFreeAccountUsage.mockClear();
    loadAssignmentBuilderV3Data.mockClear();
    classAssignmentCount.mockClear();
    isFreeTierEnabled.mockResolvedValue(true);
    guardTeachingFormAction.mockResolvedValue(null);
    classAssignmentCount.mockResolvedValue(1);
  });

  test('loader succeeds for an approved free-tier teacher', async () => {
    const result = await loader({
      request: new Request('http://localhost/app/assignments/new'),
      params: {},
      context: {} as never,
    } as never);
    expect(result.selectableTypes.length).toBeGreaterThan(0);
    expect(result.siteLicenseLockedAssignmentTiles).toHaveLength(0);
  });

  test('first-assignment query preselects Class Starter defaults', async () => {
    const result = await loader({
      request: new Request(
        'http://localhost/app/assignments/new?first=1&assignmentTypeId=type-class-starter&classId=class-1'
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.isFirstAssignment).toBe(true);
    expect(result.defaults.assignmentTypeId).toBe('type-class-starter');
    expect(result.defaults.classId).toBe('class-1');
    expect(result.defaults.title).toBe(FIRST_ASSIGNMENT_DEFAULT_TITLE);
    expect(result.defaults.prompt).toBe(FIRST_ASSIGNMENT_DEFAULT_PROMPT);
    expect(result.defaults.pointValue).toBe(String(FIRST_ASSIGNMENT_DEFAULT_POINT_VALUE));
  });

  test('first-assignment intro recommends the Class Starter in Brian\'s words', () => {
    expect(FIRST_ASSIGNMENT_INTRO).toBe(
      "You're approved! For your first assignment, we recommend this Class Starter: a short, low-stakes write that gets every student easing into Yawp! on day one. We've had great luck with this one, but feel free to edit or change it if you'd like."
    );
  });

  test('prompt query pre-fills the assignment prompt when not first assignment', async () => {
    const result = await loader({
      request: new Request(
        'http://localhost/app/assignments/new?assignmentTypeId=type-1&prompt=Argue%20for%20mercy'
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.isFirstAssignment).toBe(false);
    expect(result.defaults.prompt).toBe('Argue for mercy');
    expect(result.defaults.title).toBe('');
  });

  test('title query pre-fills the assignment title when not first assignment', async () => {
    const result = await loader({
      request: new Request(
        'http://localhost/app/assignments/new?assignmentTypeId=type-1&title=Copy%20of%20Essay'
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.defaults.title).toBe('Copy of Essay');
  });

  test('apHistoryLibraryEntryId query is passed through to the builder', async () => {
    const result = await loader({
      request: new Request(
        'http://localhost/app/assignments/new?assignmentTypeId=type-1&apHistoryLibraryEntryId=apush-dbq-1'
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.apHistoryLibraryEntryId).toBe('apush-dbq-1');
  });
  // Brian, Dec 11: the builder shows the sources beside the prompt, so the
  // teacher sees what students will read before creating the assignment.
  test('sourcePacketEntryId query loads that packet for the builder', async () => {
    // Whatever the library holds in this run (another test file may mock it).
    const { AP_LANG_SYNTHESIS_PACKETS } = await import(
      '~/domain/source-packets/ap-lang-synthesis/packets'
    );
    const packet = AP_LANG_SYNTHESIS_PACKETS[0];
    loadAssignmentBuilderV3Data.mockResolvedValueOnce({
      assignmentTypes: [
        {
          id: 'type-syn',
          title: 'AP Lang: Synthesis Essay',
          kind: 'ap_lang_synthesis',
          rubricName: null,
          collaborationSupported: false,
          gradesGrammar: false,
          quotaExhausted: false,
          unavailableReason: null,
        },
      ],
      siteLicenseLockedAssignmentTiles: [],
      classes: [{ id: 'class-1', label: 'Grade 11 · Period 1' }],
    } as never);
    const result = await loader({
      request: new Request(
        `http://localhost/app/assignments/new?assignmentTypeId=type-syn&sourcePacketEntryId=${packet.libraryEntryId}`
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.sourcePacketEntryId).toBe(packet.libraryEntryId);
    expect(result.sourcePacket?.libraryEntryId).toBe(packet.libraryEntryId);
    expect(result.sourcePacket?.sources.length).toBe(packet.sources.length);
  });

  test('no packet for the builder when the source_packets flag is off', async () => {
    isFeatureFlagEnabled.mockResolvedValueOnce(false);
    loadAssignmentBuilderV3Data.mockResolvedValueOnce({
      assignmentTypes: [
        {
          id: 'type-syn',
          title: 'AP Lang: Synthesis Essay',
          kind: 'ap_lang_synthesis',
          rubricName: null,
          collaborationSupported: false,
          gradesGrammar: false,
          quotaExhausted: false,
          unavailableReason: null,
        },
      ],
      siteLicenseLockedAssignmentTiles: [],
      classes: [{ id: 'class-1', label: 'Grade 11 · Period 1' }],
    } as never);
    const result = await loader({
      request: new Request(
        'http://localhost/app/assignments/new?assignmentTypeId=type-syn&sourcePacketEntryId=ap-lang-synthesis-lawns-and-water'
      ),
      params: {},
      context: {} as never,
    } as never);
    expect(result.sourcePacket).toBeNull();
  });
});
