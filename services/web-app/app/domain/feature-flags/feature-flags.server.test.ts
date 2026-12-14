import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { featureFlagPrismaTables } from './feature-flags.server.test-support';

const prisma = featureFlagPrismaTables();

mock.module('~/utils/db.server', () => ({ prisma }));

const {
  isFeatureFlagEnabled,
  isFreeTierCapabilityEnabled,
  isFreeTierEnabled,
  isLessonPlannerEnabled,
  isLoungeCommunityEnabled,
  listFeatureFlags,
  setFeatureFlag,
  findUnknownOrganizationIds,
} = await import('./feature-flags.server');
const {
  GUIDED_TOURS_FLAG,
  FREE_TIER_WELCOME_VIDEO_FLAG,
  FREE_TIER_INVITE_REMINDERS_FLAG,
  DEMO_FEEDBACK_FLAG,
  INTERNAL_RUBRICS_FLAG,
  LESSON_PLANNER_FLAG,
  FREE_TIER_FLAG,
  TEACHER_PROMPT_GENERATOR_FLAG,
  DOCUMENT_EDITOR_V2_FLAG,
  YAWP_ON_ASSIGNMENT_CREATE_FLAG,
  EXIT_TICKET_GRADING_V2_FLAG,
  SOURCE_PACKETS_FLAG,
  AP_LANG_PRACTICE_FLAG,
  TEACHER_LOUNGE_FLAG,
  EXIT_TICKET_BUILDER_V3_FLAG,
  EXIT_TICKET_CLASS_SUMMARY_FLAG,
  ASSIGNMENT_TYPE_LANDING_V2_FLAG,
  ASSIGNMENT_TYPE_LANDING_THESIS_ESSAY_FLAG,
  ASSIGNMENT_TYPE_LESSON_PLANS_FLAG,
  HOW_TO_TEACH_IT_FLAG,
  ASSIGNMENTS_GROUPED_BY_TYPE_FLAG,
  LOUNGE_COMMUNITY_FLAG,
  THESIS_ESSAY_DECKS_FLAG,
  FOLDED_FREE_TIER_LEGACY_SETTINGS,
} = await import('./feature-flags');

const NAME = 'feature_flag.lesson_planner';
const FREE_TIER_NAME = 'feature_flag.free_tier';
/** Removed with its feature; its Setting row may still exist in a database. */
const REMOVED_NAME = 'feature_flag.daily_pages_paragraph_type_and_writing_time';

function mockLessonPlannerRollout(
  lessonPlannerValue: string,
  freeTierValue = '{"mode":"everyone","orgIds":[]}'
) {
  prisma.setting.findMany.mockImplementation(
    ({ where }: { where: { name: { in: string[] } } }) =>
      Promise.resolve(
        where.name.in
          .filter((name) => name === FREE_TIER_NAME)
          .map((name) => ({ name, value: freeTierValue }))
      )
  );
  prisma.setting.findUnique.mockImplementation(({ where }: { where: { name: string } }) => {
    if (where.name === FREE_TIER_NAME) {
      return Promise.resolve({ value: freeTierValue });
    }
    if (where.name === NAME) {
      return Promise.resolve({ value: lessonPlannerValue });
    }
    return Promise.resolve(null);
  });
}

describe('feature flags (server)', () => {
  beforeEach(() => {
    prisma.adminConfigAudit.create.mockReset();
    prisma.adminConfigAudit.create.mockResolvedValue({ id: 'audit-1' });
  });
  beforeEach(() => {
    // Other suites mock db.server in the same process; take it back.
    mock.module('~/utils/db.server', () => ({ prisma }));
    prisma.setting.findUnique.mockReset();
    prisma.setting.findMany.mockReset().mockResolvedValue([]);
    prisma.setting.upsert.mockReset();
    prisma.organization.findMany.mockReset();
  });

  test('tours stay off without a row on demo and production and support organization targeting', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const environment of ['demo', 'production']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(GUIDED_TOURS_FLAG, 'free')).toBe(false);
        prisma.setting.findUnique.mockResolvedValue({ value: '{"mode":"targeted","orgIds":["free"]}' });
        expect(await isFeatureFlagEnabled(GUIDED_TOURS_FLAG, 'free')).toBe(true);
        expect(await isFeatureFlagEnabled(GUIDED_TOURS_FLAG, 'other')).toBe(false);
      }
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('demo feedback has no runtime override and stays off without a row in demo and production', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const environment of ['demo', 'production']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(DEMO_FEEDBACK_FLAG)).toBe(false);
        expect(prisma.setting.findUnique).toHaveBeenCalledWith({ where: { name: 'feature_flag.demo-feedback-widget' }, select: { value: true } });
      }
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('Rubrics from Yawp Internal is off with no row and follows per-school targeting', async () => {
    prisma.setting.findUnique.mockResolvedValue(null);
    expect(await isFeatureFlagEnabled(INTERNAL_RUBRICS_FLAG, 'org-1')).toBe(false);
    expect(prisma.setting.findUnique.mock.calls[0]?.[0]).toMatchObject({
      where: { name: 'feature_flag.internal_rubrics' },
    });
    prisma.setting.findUnique.mockResolvedValue({ value: '{"mode":"targeted","orgIds":["org-1"]}' });
    expect(await isFeatureFlagEnabled(INTERNAL_RUBRICS_FLAG, 'org-1')).toBe(true);
    expect(await isFeatureFlagEnabled(INTERNAL_RUBRICS_FLAG, 'org-2')).toBe(false);
    expect(await isFeatureFlagEnabled(INTERNAL_RUBRICS_FLAG, null)).toBe(false);
    prisma.setting.findUnique.mockResolvedValue({ value: '{"mode":"everyone","orgIds":[]}' });
    expect(await isFeatureFlagEnabled(INTERNAL_RUBRICS_FLAG, 'org-2')).toBe(true);
  });

  test('assignment-type landing flags default on for demo and preview, off on production', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const key of [
        'assignment-type-landing-v2',
        'assignment-type-landing-thesis-essay',
        'assignment-type-lesson-plans',
      ] as const) {
        for (const environment of ['demo', 'preview']) {
          process.env.YAWP_ENVIRONMENT = environment;
          prisma.setting.findUnique.mockResolvedValue(null);
          expect({ key, environment, on: await isFeatureFlagEnabled(key) }).toEqual({
            key,
            environment,
            on: true,
          });
        }
        process.env.YAWP_ENVIRONMENT = 'production';
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(key, 'org-1')).toBe(false);
        prisma.setting.findUnique.mockResolvedValue({
          value: '{"mode":"targeted","orgIds":["org-1"]}',
        });
        expect(await isFeatureFlagEnabled(key, 'org-1')).toBe(true);
        expect(await isFeatureFlagEnabled(key, 'org-2')).toBe(false);
      }
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('exit ticket builder v3 is off everywhere until a row turns it on', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const environment of ['demo', 'preview', 'production']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(EXIT_TICKET_BUILDER_V3_FLAG)).toBe(
          false
        );
      }
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"targeted","orgIds":["org_pilot"]}',
      });
      expect(
        await isFeatureFlagEnabled(EXIT_TICKET_BUILDER_V3_FLAG, 'org_pilot')
      ).toBe(true);
      expect(
        await isFeatureFlagEnabled(EXIT_TICKET_BUILDER_V3_FLAG, 'org_other')
      ).toBe(false);
      expect(prisma.setting.findUnique).toHaveBeenCalledWith({
        where: { name: 'feature_flag.exit-ticket-builder-v3' },
        select: { value: true },
      });
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('teacher prompt generator defaults on for demo and preview without a row', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    const flagName = 'feature_flag.teacher-prompt-generator';
    try {
      for (const environment of ['demo', 'preview']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(TEACHER_PROMPT_GENERATOR_FLAG)).toBe(
          true
        );
      }
      process.env.YAWP_ENVIRONMENT = 'production';
      prisma.setting.findUnique.mockResolvedValue(null);
      expect(await isFeatureFlagEnabled(TEACHER_PROMPT_GENERATOR_FLAG)).toBe(
        false
      );
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"everyone","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(TEACHER_PROMPT_GENERATOR_FLAG)).toBe(
        true
      );
      expect(prisma.setting.findUnique).toHaveBeenCalledWith({
        where: { name: flagName },
        select: { value: true },
      });
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test("Teacher's Lounge community is off with no row and follows per-school targeting", async () => {
    prisma.setting.findUnique.mockResolvedValue(null);
    expect(await isLoungeCommunityEnabled('org-1')).toBe(false);
    expect(prisma.setting.findUnique.mock.calls[0]?.[0]).toMatchObject({
      where: { name: 'feature_flag.teacher_lounge_community' },
    });
    prisma.setting.findUnique.mockResolvedValue({ value: '{"mode":"targeted","orgIds":["org-1"]}' });
    expect(await isLoungeCommunityEnabled('org-1')).toBe(true);
    expect(await isLoungeCommunityEnabled('org-2')).toBe(false);
    expect(await isLoungeCommunityEnabled(null)).toBe(false);
  });

  test('Yawp! on assignment create: on for demo and previews, per school on production', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const environment of ['demo', 'preview']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(YAWP_ON_ASSIGNMENT_CREATE_FLAG, 'org-1')).toBe(true);
      }
      process.env.YAWP_ENVIRONMENT = 'production';
      prisma.setting.findUnique.mockResolvedValue(null);
      expect(await isFeatureFlagEnabled(YAWP_ON_ASSIGNMENT_CREATE_FLAG, 'org-1')).toBe(false);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"targeted","orgIds":["org-1"]}',
      });
      expect(await isFeatureFlagEnabled(YAWP_ON_ASSIGNMENT_CREATE_FLAG, 'org-1')).toBe(true);
      expect(await isFeatureFlagEnabled(YAWP_ON_ASSIGNMENT_CREATE_FLAG, 'org-2')).toBe(false);
      expect(prisma.setting.findUnique).toHaveBeenCalledWith({
        where: { name: 'feature_flag.yawp-on-assignment-create' },
        select: { value: true },
      });
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('document editor v2 on demo follows the Feature Flags switch, off by default', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      process.env.YAWP_ENVIRONMENT = 'demo';
      prisma.setting.findUnique.mockResolvedValue(null);
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(false);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"everyone","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(true);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"off","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('document editor v2 lists as switchable on demo', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      process.env.YAWP_ENVIRONMENT = 'demo';
      prisma.setting.findMany.mockResolvedValue([]);
      const flags = await listFeatureFlags();
      expect(
        flags.find((flag) => flag.key === DOCUMENT_EDITOR_V2_FLAG)
      ).toMatchObject({ mode: 'off', enabled: false, runtimeOverride: null });
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('document editor v2 on preview: on by default, then follows the saved switch', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      process.env.YAWP_ENVIRONMENT = 'preview';
      prisma.setting.findUnique.mockResolvedValue(null);
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(true);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"off","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(false);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"everyone","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('document editor v2 defaults on for preview, off on production', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    const flagName = 'feature_flag.document-editor-v2';
    try {
      for (const environment of ['preview']) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(true);
      }
      process.env.YAWP_ENVIRONMENT = 'production';
      prisma.setting.findUnique.mockResolvedValue(null);
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(false);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"everyone","orgIds":[]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG)).toBe(true);
      prisma.setting.findUnique.mockResolvedValue({
        value: '{"mode":"targeted","orgIds":["org-1"]}',
      });
      expect(await isFeatureFlagEnabled(DOCUMENT_EDITOR_V2_FLAG, 'org-1')).toBe(
        false
      );
      expect(prisma.setting.findUnique).toHaveBeenCalledWith({
        where: { name: flagName },
        select: { value: true },
      });
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('defaults off when no row exists', async () => {
    prisma.setting.findUnique.mockResolvedValue(null);
    expect(await isFeatureFlagEnabled(LESSON_PLANNER_FLAG)).toBe(false);
    expect(prisma.setting.findUnique).toHaveBeenCalledWith({
      where: { name: NAME },
      select: { value: true },
    });
  });

  test('legacy "true" is on for every school, and with no school', async () => {
    mockLessonPlannerRollout('true');
    expect(await isLessonPlannerEnabled('org-1')).toBe(true);
    expect(await isLessonPlannerEnabled(null)).toBe(true);
    expect(await isFeatureFlagEnabled(LESSON_PLANNER_FLAG)).toBe(true);
  });

  test('legacy "false" is off', async () => {
    mockLessonPlannerRollout('false');
    expect(await isLessonPlannerEnabled('org-1')).toBe(false);
  });

  test('everyone is on for every school', async () => {
    mockLessonPlannerRollout('{"mode":"everyone","orgIds":[]}');
    expect(await isLessonPlannerEnabled('org-9')).toBe(true);
    expect(await isLessonPlannerEnabled(null)).toBe(true);
  });

  test('off is off for every school', async () => {
    mockLessonPlannerRollout('{"mode":"off","orgIds":["org-1"]}');
    expect(await isLessonPlannerEnabled('org-1')).toBe(false);
  });

  test('targeted is on only for the listed schools', async () => {
    mockLessonPlannerRollout('{"mode":"targeted","orgIds":["org-1","org-2"]}');
    expect(await isFeatureFlagEnabled(LESSON_PLANNER_FLAG, 'org-1')).toBe(true);
    expect(await isLessonPlannerEnabled('org-2')).toBe(true);
    expect(await isLessonPlannerEnabled('org-3')).toBe(false);
    expect(await isLessonPlannerEnabled(null)).toBe(false);
    expect(await isFeatureFlagEnabled(LESSON_PLANNER_FLAG)).toBe(false);
  });

  test('reads the row fresh on every call, so a toggle applies at once', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    process.env.YAWP_ENVIRONMENT = 'production';
    try {
      mockLessonPlannerRollout('false');
      expect(await isLessonPlannerEnabled('org-1')).toBe(false);
      mockLessonPlannerRollout('{"mode":"targeted","orgIds":["org-1"]}');
      expect(await isLessonPlannerEnabled('org-1')).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('does not require free tier when lesson planner is on for a school', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    process.env.YAWP_ENVIRONMENT = 'production';
    try {
      mockLessonPlannerRollout(
        '{"mode":"everyone","orgIds":[]}',
        '{"mode":"off","orgIds":[]}'
      );
      expect(await isFreeTierCapabilityEnabled('org-1')).toBe(false);
      expect(await isLessonPlannerEnabled('org-1')).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('fails closed (off) when the database read fails', async () => {
    mockLessonPlannerRollout('true');
    prisma.setting.findUnique.mockRejectedValue(new Error('db down'));
    const error = console.error;
    console.error = () => {};
    try {
      expect(await isLessonPlannerEnabled('org-1')).toBe(false);
    } finally {
      console.error = error;
    }
  });

  test('feature_flag_read_failed logs event metadata with a message string only', async () => {
    const errorLog = mock((..._args: unknown[]) => {});
    const originalError = console.error;
    console.error = errorLog as typeof console.error;
    try {
      mockLessonPlannerRollout('true');
      prisma.setting.findUnique.mockImplementation(({ where }: { where: { name: string } }) => {
        if (where.name === FREE_TIER_NAME) {
          return Promise.resolve({ value: '{"mode":"everyone","orgIds":[]}' });
        }
        return Promise.reject(new Error('flag read timeout'));
      });
      expect(await isLessonPlannerEnabled('org-1')).toBe(false);
      const serialized = JSON.stringify(errorLog.mock.calls);
      expect(serialized).toContain('feature_flag_read_failed');
      expect(serialized).toContain('flag read timeout');
      expect(serialized).toContain('"error":');
      expect(serialized).not.toContain('postgresql://');
    } finally {
      console.error = originalError;
    }
  });

  test('feature_flag_read_failed omits prisma connection strings from logs', async () => {
    const errorLog = mock((..._args: unknown[]) => {});
    const originalError = console.error;
    console.error = errorLog as typeof console.error;
    try {
      prisma.setting.findUnique.mockRejectedValue(
        Object.assign(
          new Error(
            "Can't reach database server at `postgresql://yawp:SECRET@127.0.0.1:5432/yawp`",
          ),
          { name: 'PrismaClientInitializationError' },
        ),
      );
      expect(await isFeatureFlagEnabled(LESSON_PLANNER_FLAG, 'org-1')).toBe(false);
      const serialized = JSON.stringify(errorLog.mock.calls);
      expect(serialized).toContain('feature_flag_read_failed');
      expect(serialized).not.toContain('SECRET');
      expect(serialized).not.toContain('postgresql://');
    } finally {
      console.error = originalError;
    }
  });

  test('lists every registered flag, off when it has no row', async () => {
    prisma.setting.findMany.mockResolvedValue([]);
    const flags = await listFeatureFlags();
    expect(flags.map((flag) => flag.key)).toEqual([
      LESSON_PLANNER_FLAG,
      INTERNAL_RUBRICS_FLAG,
      FREE_TIER_FLAG,
      'lesson_planner_intake_v2',
      'lesson_planner_stack_v2',
      'lesson_planner_deck_v2',
      'lesson_planner_stack_panel',
      'lesson_planner_plan_export_v2',
      'lesson_planner_stack_v3',
      'lesson_planner_share',
      'lesson_planner_run_show',
      'lesson_planner_templates',
      'lesson_planner_deck_gallery',
      'lesson_planner_uploads',
      'lesson_planner_teach_notes',
      'lesson_planner_library_v2',
      'lesson_planner_upload_pictures',
      'lesson_planner_teach_my_slides',
      'lesson_planner_refresh_my_deck',
      'lesson_planner_active_time',
      'lesson_planner_writing_override',
      'lesson_planner_deck_kit_v4',
      'lesson_planner_deck_kit_v41',
      'classcode-unique',
      LOUNGE_COMMUNITY_FLAG,
      THESIS_ESSAY_DECKS_FLAG,
      DEMO_FEEDBACK_FLAG,
      GUIDED_TOURS_FLAG,
      FREE_TIER_WELCOME_VIDEO_FLAG,
      FREE_TIER_INVITE_REMINDERS_FLAG,
      TEACHER_PROMPT_GENERATOR_FLAG,
      'assignment-type-landing-v2',
      'assignment-type-landing-thesis-essay',
      'assignment-type-lesson-plans',
      'assignment-type-how-to-teach-it',
      TEACHER_LOUNGE_FLAG,
      EXIT_TICKET_BUILDER_V3_FLAG,
      EXIT_TICKET_CLASS_SUMMARY_FLAG,
      ASSIGNMENTS_GROUPED_BY_TYPE_FLAG,
      EXIT_TICKET_GRADING_V2_FLAG,
      SOURCE_PACKETS_FLAG,
      AP_LANG_PRACTICE_FLAG,
      DOCUMENT_EDITOR_V2_FLAG,
      YAWP_ON_ASSIGNMENT_CREATE_FLAG,
    ]);
    expect(flags[1]).toMatchObject({ key: INTERNAL_RUBRICS_FLAG, mode: 'off', enabled: false });
    expect(flags[2]).toMatchObject({ key: FREE_TIER_FLAG, mode: 'off', enabled: false });
    expect(flags.find((flag) => flag.key === THESIS_ESSAY_DECKS_FLAG)).toMatchObject({ mode: 'off', enabled: false });
    expect(flags[0]).toMatchObject({
      key: LESSON_PLANNER_FLAG,
      mode: 'off',
      orgIds: [],
      enabled: false,
      updatedAt: null,
      lastChangedBy: null,
    });
    expect(flags[0].label.length).toBeGreaterThan(0);
  });

  test('never lists the removed writing-conditions flag, even with its row still stored', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { name: REMOVED_NAME, value: 'true', description: null, updatedAt: new Date() },
    ]);
    const flags = await listFeatureFlags();
    expect(flags.map((flag) => flag.key)).toEqual([
      LESSON_PLANNER_FLAG,
      INTERNAL_RUBRICS_FLAG,
      FREE_TIER_FLAG,
      'lesson_planner_intake_v2',
      'lesson_planner_stack_v2',
      'lesson_planner_deck_v2',
      'lesson_planner_stack_panel',
      'lesson_planner_plan_export_v2',
      'lesson_planner_stack_v3',
      'lesson_planner_share',
      'lesson_planner_run_show',
      'lesson_planner_templates',
      'lesson_planner_deck_gallery',
      'lesson_planner_uploads',
      'lesson_planner_teach_notes',
      'lesson_planner_library_v2',
      'lesson_planner_upload_pictures',
      'lesson_planner_teach_my_slides',
      'lesson_planner_refresh_my_deck',
      'lesson_planner_active_time',
      'lesson_planner_writing_override',
      'lesson_planner_deck_kit_v4',
      'lesson_planner_deck_kit_v41',
      'classcode-unique',
      LOUNGE_COMMUNITY_FLAG,
      THESIS_ESSAY_DECKS_FLAG,
      DEMO_FEEDBACK_FLAG,
      GUIDED_TOURS_FLAG,
      FREE_TIER_WELCOME_VIDEO_FLAG,
      FREE_TIER_INVITE_REMINDERS_FLAG,
      TEACHER_PROMPT_GENERATOR_FLAG,
      'assignment-type-landing-v2',
      'assignment-type-landing-thesis-essay',
      'assignment-type-lesson-plans',
      'assignment-type-how-to-teach-it',
      TEACHER_LOUNGE_FLAG,
      EXIT_TICKET_BUILDER_V3_FLAG,
      EXIT_TICKET_CLASS_SUMMARY_FLAG,
      ASSIGNMENTS_GROUPED_BY_TYPE_FLAG,
      EXIT_TICKET_GRADING_V2_FLAG,
      SOURCE_PACKETS_FLAG,
      AP_LANG_PRACTICE_FLAG,
      DOCUMENT_EDITOR_V2_FLAG,
      YAWP_ON_ASSIGNMENT_CREATE_FLAG,
    ]);
    expect(flags[0]).toMatchObject({ mode: 'off', enabled: false });
    const where = prisma.setting.findMany.mock.calls[0]?.[0].where;
    expect(where.name.in).not.toContain(REMOVED_NAME);
  });

  test('lists the stored state and who last changed it', async () => {
    const updatedAt = new Date('2026-10-07T16:00:00Z');
    prisma.setting.findMany.mockResolvedValue([
      { name: NAME, value: 'true', description: 'Last changed by ops@yawp.school', updatedAt },
    ]);
    const [flag] = await listFeatureFlags();
    expect(flag).toMatchObject({
      mode: 'everyone',
      orgIds: [],
      enabled: true,
      updatedAt: updatedAt.toISOString(),
      lastChangedBy: 'ops@yawp.school',
    });
  });

  test('lists a targeted flag with its schools; enabled is false for legacy readers', async () => {
    prisma.setting.findMany.mockResolvedValue([
      {
        name: NAME,
        value: '{"mode":"targeted","orgIds":["org-1"]}',
        description: 'Last changed by ops@yawp.school',
        updatedAt: new Date('2026-10-07T16:00:00Z'),
      },
    ]);
    const [flag] = await listFeatureFlags();
    expect(flag).toMatchObject({ mode: 'targeted', orgIds: ['org-1'], enabled: false });
  });

  test('turning a flag on for everyone upserts its row as JSON and records the operator', async () => {
    prisma.setting.findUnique.mockResolvedValue(null);
    const updatedAt = new Date('2026-10-07T16:00:00Z');
    const stored = '{"mode":"everyone","orgIds":[]}';
    prisma.setting.upsert.mockResolvedValue({
      name: NAME,
      value: stored,
      description: 'Last changed by ops@yawp.school',
      updatedAt,
    });

    const result = await setFeatureFlag(
      LESSON_PLANNER_FLAG,
      { mode: 'everyone', orgIds: [] },
      'ops@yawp.school'
    );

    const args = prisma.setting.upsert.mock.calls[0]?.[0];
    expect(args.where).toEqual({ name: NAME });
    expect(JSON.parse(args.create.value)).toEqual({ mode: 'everyone', orgIds: [] });
    expect(args.create).toMatchObject({
      name: NAME,
      valueType: 'json',
      description: 'Last changed by ops@yawp.school',
    });
    expect(JSON.parse(args.update.value)).toEqual({ mode: 'everyone', orgIds: [] });
    expect(args.update.description).toBe('Last changed by ops@yawp.school');
    expect(args.update.updatedAt).toBeInstanceOf(Date);
    expect(result).toMatchObject({
      previous: { mode: 'off', orgIds: [] },
      changed: true,
      flag: {
        key: LESSON_PLANNER_FLAG,
        mode: 'everyone',
        orgIds: [],
        enabled: true,
      },
    });
  });

  test('targets a flag at schools, deduped, and reports the previous value', async () => {
    prisma.setting.findUnique.mockResolvedValue({ value: 'true' });
    prisma.setting.upsert.mockImplementation(async (args: { update: { value: string } }) => ({
      name: NAME,
      value: args.update.value,
      description: 'Last changed by ops@yawp.school',
      updatedAt: new Date(),
    }));
    const result = await setFeatureFlag(
      LESSON_PLANNER_FLAG,
      { mode: 'targeted', orgIds: ['org-1', 'org-2', 'org-1'] },
      'ops@yawp.school'
    );
    expect(JSON.parse(prisma.setting.upsert.mock.calls[0]?.[0].update.value)).toEqual({
      mode: 'targeted',
      orgIds: ['org-1', 'org-2'],
    });
    expect(result).toMatchObject({
      previous: { mode: 'everyone', orgIds: [] },
      changed: true,
      flag: { mode: 'targeted', orgIds: ['org-1', 'org-2'], enabled: false },
    });
  });

  test('the same schools in another order are reported as unchanged', async () => {
    prisma.setting.findUnique.mockResolvedValue({
      value: '{"mode":"targeted","orgIds":["org-2","org-1"]}',
    });
    prisma.setting.upsert.mockImplementation(async (args: { update: { value: string } }) => ({
      name: NAME,
      value: args.update.value,
      description: null,
      updatedAt: new Date(),
    }));
    const result = await setFeatureFlag(
      LESSON_PLANNER_FLAG,
      { mode: 'targeted', orgIds: ['org-1', 'org-2'] },
      'ops@yawp.school'
    );
    expect(result.changed).toBe(false);
  });

  test('setting a flag to its current state is reported as unchanged', async () => {
    prisma.setting.findUnique.mockResolvedValue({ value: 'false' });
    prisma.setting.upsert.mockResolvedValue({
      name: NAME,
      value: '{"mode":"off","orgIds":[]}',
      description: 'Last changed by ops@yawp.school',
      updatedAt: new Date(),
    });
    const result = await setFeatureFlag(
      LESSON_PLANNER_FLAG,
      { mode: 'off', orgIds: [] },
      'ops@yawp.school'
    );
    expect(result.changed).toBe(false);
    expect(result.flag.enabled).toBe(false);
    expect(prisma.adminConfigAudit.create).toHaveBeenCalled();
    expect(result.flag.mode).toBe('off');
  });

  test('free tier ignores legacy onboarding/inapp rows when primary is off', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { name: 'feature_flag.free_tier', value: '{"mode":"off","orgIds":[]}' },
    ]);
    prisma.setting.findUnique.mockResolvedValue({
      value: '{"mode":"off","orgIds":[]}',
    });
    expect(await isFreeTierCapabilityEnabled('org-1')).toBe(false);
    expect(await isFreeTierEnabled()).toBe(false);
  });

  test('free tier uses primary row when on; legacy off does not block', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { name: 'feature_flag.free_tier', value: '{"mode":"targeted","orgIds":["org-1"]}' },
    ]);
    expect(await isFreeTierCapabilityEnabled('org-1')).toBe(true);
    expect(await isFreeTierCapabilityEnabled('org-2')).toBe(false);
    expect(await isFreeTierEnabled()).toBe(false);
  });

  test('demo and preview default free tier on without rows', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      for (const environment of ['demo', 'preview'] as const) {
        process.env.YAWP_ENVIRONMENT = environment;
        prisma.setting.findUnique.mockResolvedValue(null);
        prisma.setting.findMany.mockResolvedValue([]);
        expect(await isFreeTierCapabilityEnabled('org-1')).toBe(true);
        expect(await isFreeTierEnabled()).toBe(true);
      }
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('source packets: on in demo and previews, off in production without a row', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      prisma.setting.findUnique.mockResolvedValue(null);
      for (const environment of ['demo', 'preview'] as const) {
        process.env.YAWP_ENVIRONMENT = environment;
        expect(await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, 'org-1')).toBe(true);
      }
      process.env.YAWP_ENVIRONMENT = 'production';
      expect(await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, 'org-1')).toBe(false);
      prisma.setting.findUnique.mockResolvedValue({
        value: JSON.stringify({ mode: 'targeted', orgIds: ['org-1'] }),
      });
      expect(await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, 'org-1')).toBe(true);
      expect(await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, 'org-2')).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('AP Lang practice: on in demo and previews, off in production without a row', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    try {
      prisma.setting.findUnique.mockResolvedValue(null);
      for (const environment of ['demo', 'preview'] as const) {
        process.env.YAWP_ENVIRONMENT = environment;
        expect(await isFeatureFlagEnabled(AP_LANG_PRACTICE_FLAG, 'org-1')).toBe(true);
      }
      process.env.YAWP_ENVIRONMENT = 'production';
      expect(await isFeatureFlagEnabled(AP_LANG_PRACTICE_FLAG, 'org-1')).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('production fails closed when primary rows are missing', async () => {
    const previous = process.env.YAWP_ENVIRONMENT;
    process.env.YAWP_ENVIRONMENT = 'production';
    prisma.setting.findUnique.mockResolvedValue(null);
    prisma.setting.findMany.mockResolvedValue([]);
    try {
      expect(await isFreeTierCapabilityEnabled('org-1')).toBe(false);
      expect(await isFreeTierEnabled()).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.YAWP_ENVIRONMENT;
      else process.env.YAWP_ENVIRONMENT = previous;
    }
  });

  test('finds organizations that do not exist with one query', async () => {
    prisma.organization.findMany.mockResolvedValue([{ id: 'org-1' }]);
    expect(await findUnknownOrganizationIds(['org-1', 'org-404'])).toEqual(['org-404']);
    expect(prisma.organization.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.organization.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['org-1', 'org-404'] } },
      select: { id: true },
    });
    expect(await findUnknownOrganizationIds([])).toEqual([]);
    expect(prisma.organization.findMany).toHaveBeenCalledTimes(1);
  });
});

for (const deployment of ['demo', 'production']) {
  for (const mode of ['off', 'everyone', 'targeted']) {
    test(`reports persisted and effective free tier separately: ${deployment} / ${mode}`, async () => {
      const oldEnvironment = process.env.YAWP_ENVIRONMENT;
      const oldSlug = process.env.PREVIEW_SLUG;
      process.env.YAWP_ENVIRONMENT = deployment;
      delete process.env.PREVIEW_SLUG;
      try {
        const orgIds = mode === 'targeted' ? ['org-1'] : [];
        prisma.setting.findMany.mockResolvedValue([{ name: 'feature_flag.free_tier', value: JSON.stringify({ mode, orgIds }), description: null, updatedAt: new Date('2026-10-14T00:00:00Z') }]);
        const flag = (await listFeatureFlags()).find((f) => f.key === FREE_TIER_FLAG)!;
        expect(flag).toMatchObject({
          mode: deployment === 'demo' ? 'everyone' : mode,
          persisted: { mode, orgIds },
          effective: deployment === 'demo' ? { mode: 'everyone', orgIds: [] } : { mode, orgIds },
          runtimeOverride: deployment === 'demo' ? 'non_production_default' : null,
        });
        expect(prisma.setting.upsert).not.toHaveBeenCalled();
      } finally {
        if (oldEnvironment === undefined) delete process.env.YAWP_ENVIRONMENT; else process.env.YAWP_ENVIRONMENT = oldEnvironment;
        if (oldSlug === undefined) delete process.env.PREVIEW_SLUG; else process.env.PREVIEW_SLUG = oldSlug;
      }
    });
  }
}
