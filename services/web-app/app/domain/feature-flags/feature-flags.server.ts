import { writeAdminConfigAudit } from '~/domain/admin-config/admin-config-audit.server';
import { prisma } from '~/utils/db.server';
import { buildSafeErrorForLog } from '~/utils/server-error-request-context.server';
import {
  LOUNGE_COMMUNITY_FLAG,
  LESSON_PLANNER_INTAKE_V2_FLAG,
  LESSON_PLANNER_STACK_V2_FLAG,
  LESSON_PLANNER_DECK_V2_FLAG,
  LESSON_PLANNER_PLAN_EXPORT_V2_FLAG,
  LESSON_PLANNER_STACK_V3_FLAG,
  LESSON_PLANNER_SHARE_FLAG,
  LESSON_PLANNER_RUN_SHOW_FLAG,
  LESSON_PLANNER_TEMPLATES_FLAG,
  LESSON_PLANNER_DECK_GALLERY_FLAG,
  LESSON_PLANNER_UPLOADS_FLAG,
  LESSON_PLANNER_UPLOAD_PICTURES_FLAG,
  LESSON_PLANNER_TEACH_MY_SLIDES_FLAG,
  LESSON_PLANNER_REFRESH_MY_DECK_FLAG,
  LESSON_PLANNER_ACTIVE_TIME_FLAG,
  LESSON_PLANNER_WRITING_OVERRIDE_FLAG,
  LESSON_PLANNER_DECK_KIT_V4_FLAG,
  LESSON_PLANNER_DECK_KIT_V41_FLAG,
  LESSON_PLANNER_DECK_STUDIO_FLAG,
  LESSON_PLANNER_DECK_CHAT_FLAG,
  LESSON_PLANNER_CONTEXT_TOOLS_FLAG,
  LESSON_PLANNER_FOUND_PICTURES_FLAG,
  LESSON_PLANNER_GENRE_RULES_FLAG,
  LESSON_PLANNER_PROGRESSIVE_FLAG,
  LESSON_PLANNER_COLD_WRITE_FLAG,
  LESSON_PLANNER_UNIT_DAYS_FLAG,
  LESSON_PLANNER_ONE_STARTER_FLAG,
  deckUploadFlags,
  LESSON_PLANNER_TEACH_NOTES_FLAG,
  LESSON_PLANNER_LIBRARY_V2_FLAG,
  LESSON_PLANNER_STACK_PANEL_FLAG,
  FREE_TIER_FLAG,
  LESSON_PLANNER_FLAG,
  TEACHER_PROMPT_GENERATOR_FLAG,
  ASSIGNMENT_TYPE_LANDING_V2_FLAG,
  ASSIGNMENT_TYPE_LANDING_THESIS_ESSAY_FLAG,
  ASSIGNMENT_TYPE_LESSON_PLANS_FLAG,
  HOW_TO_TEACH_IT_FLAG,
  DOCUMENT_EDITOR_V2_FLAG,
  YAWP_ON_ASSIGNMENT_CREATE_FLAG,
  EXIT_TICKET_GRADING_V2_FLAG,
  FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  type FeatureFlagKey,
  type FeatureFlagMode,
  type FeatureFlagValue,
  type FeatureFlagValueInput,
  evaluateFeatureFlag,
  isFreeTierGloballyEnabled,
  featureFlagSettingName,
  normalizeFeatureFlagValue,
  parseFeatureFlagValue,
  sameFeatureFlagValue,
  serializeFeatureFlagValue,
} from './feature-flags';

export type FeatureFlagState = {
  key: FeatureFlagKey;
  label: string;
  description: string;
  /** Existing response mode, retained for backward compatibility. */
  mode: FeatureFlagMode;
  /** Parsed Setting value, before any deployment override. */
  persisted: FeatureFlagValue;
  /** Rollout used by the route gate; targeted still blocks anonymous entry. */
  effective: FeatureFlagValue;
  runtimeOverride: 'non_production_default' | null;
  /** Schools the flag is on for; empty unless mode is "targeted". */
  orgIds: string[];
  /** On for everyone. Kept for readers that predate per-school targeting. */
  enabled: boolean;
  /** When the flag was last set, or null if it never has been (default off). */
  updatedAt: string | null;
  /** The operator who last set it, as recorded by the management API. */
  lastChangedBy: string | null;
};

const LAST_CHANGED_BY_PREFIX = 'Last changed by ';
const EVERYONE: FeatureFlagValue = { mode: 'everyone', orgIds: [] };

export {
  isDemoDeployment,
  isPreviewDeployment,
  isNonProductionDefaultOnDeployment,
} from './feature-flags.deployment';
import {
  isDemoDeployment,
  isPreviewDeployment,
  isNonProductionDefaultOnDeployment,
} from './feature-flags.deployment';

function runtimeDefaultOn(key: FeatureFlagKey, env: Record<string, string | undefined>) {
  if (!isNonProductionDefaultOnDeployment(env)) return false;
  // Demo shows the classic editor unless the Feature Flags switch turns v2 on.
  if (key === DOCUMENT_EDITOR_V2_FLAG && isDemoDeployment(env)) return false;
  return (
    key === FREE_TIER_FLAG ||
    key === TEACHER_PROMPT_GENERATOR_FLAG ||
    key === ASSIGNMENT_TYPE_LANDING_V2_FLAG ||
    key === ASSIGNMENT_TYPE_LANDING_THESIS_ESSAY_FLAG ||
    key === ASSIGNMENT_TYPE_LESSON_PLANS_FLAG ||
    key === HOW_TO_TEACH_IT_FLAG ||
    key === DOCUMENT_EDITOR_V2_FLAG ||
    key === EXIT_TICKET_GRADING_V2_FLAG ||
    key === YAWP_ON_ASSIGNMENT_CREATE_FLAG
  );
}

async function readSettingValue(name: string): Promise<string | null | undefined> {
  const row = await prisma.setting.findUnique({
    where: { name },
    select: { value: true },
  });
  return row?.value;
}

type SettingReader = {
  setting: {
    findMany: (args: {
      where: { name: { in: string[] } };
      select: { name?: true; value: true };
    }) => Promise<Array<{ name?: string; value: string }>>;
  };
};

async function readParsedValues(
  names: readonly string[],
  client: SettingReader = prisma
) {
  if (names.length === 0) return [] as FeatureFlagValue[];
  if (typeof client.setting.findMany === 'function') {
    const rows = await client.setting.findMany({
      where: { name: { in: [...names] } },
      select: { name: true, value: true },
    });
    const byName = new Map(rows.map((row) => [row.name!, row.value]));
    return names.map((name) => parseFeatureFlagValue(byName.get(name)));
  }
  const findUnique = (
    client.setting as {
      findUnique?: (args: {
        where: { name: string };
        select: { value: true };
      }) => Promise<{ value: string } | null>;
    }
  ).findUnique;
  if (!findUnique) return names.map(() => parseFeatureFlagValue(undefined));
  return Promise.all(
    names.map(async (name) =>
      parseFeatureFlagValue(
        (await findUnique({ where: { name }, select: { value: true } }))?.value
      )
    )
  );
}

async function readPrimaryFlagValue(
  key: typeof FREE_TIER_FLAG,
  client: SettingReader = prisma
): Promise<FeatureFlagValue> {
  const [value] = await readParsedValues([featureFlagSettingName(key)], client);
  return value ?? { mode: 'off', orgIds: [] };
}

/** Primary `feature_flag.free_tier` rollout (demo/preview default on). */
export async function resolvedFreeTierRollout(
  client: SettingReader = prisma
): Promise<FeatureFlagValue> {
  if (isNonProductionDefaultOnDeployment(process.env)) return EVERYONE;
  return readPrimaryFlagValue(FREE_TIER_FLAG, client);
}

function stateFor(
  key: FeatureFlagKey,
  row: { value: string; description: string | null; updatedAt: Date } | null
): FeatureFlagState {
  const description = row?.description ?? '';
  const { mode, orgIds } = parseFeatureFlagValue(row?.value);
  const persisted = { mode, orgIds };
  const defaultOn = runtimeDefaultOn(key, process.env);
  return {
    key,
    label: FEATURE_FLAGS[key].label,
    description: FEATURE_FLAGS[key].description,
    mode,
    orgIds,
    persisted,
    effective: defaultOn ? EVERYONE : persisted,
    runtimeOverride: defaultOn ? 'non_production_default' : null,
    enabled: mode === 'everyone',
    updatedAt: row ? row.updatedAt.toISOString() : null,
    lastChangedBy: description.startsWith(LAST_CHANGED_BY_PREFIX)
      ? description.slice(LAST_CHANGED_BY_PREFIX.length)
      : null,
  };
}

function applyRuntimeOverrides(state: FeatureFlagState): FeatureFlagState {
  if (!runtimeDefaultOn(state.key, process.env)) return state;
  return { ...state, mode: 'everyone', orgIds: [], enabled: true };
}

/** Whether free tier is on for a school from `feature_flag.free_tier` only. */
export async function isFreeTierCapabilityEnabled(
  orgId?: string | null,
  client: SettingReader = prisma
): Promise<boolean> {
  if (isNonProductionDefaultOnDeployment(process.env)) return true;
  try {
    const primary = await readPrimaryFlagValue(FREE_TIER_FLAG, client);
    if (isFreeTierGloballyEnabled(primary)) return true;
    return evaluateFeatureFlag(primary, orgId);
  } catch (error) {
    console.error('feature_flag_read_failed', {
      key: FREE_TIER_FLAG,
      error: buildSafeErrorForLog(error),
    });
    return false;
  }
}

/**
 * Whether a flag is on for a school (organization). One indexed read of its
 * Setting row, no cache, so a change takes effect on the next request in
 * every instance. A flag targeted at schools is off when no school is given.
 * Fails closed: if the row cannot be read the feature stays off, which is
 * how it was before it shipped.
 */
export async function isFeatureFlagEnabled(
  key: FeatureFlagKey,
  orgId?: string | null
): Promise<boolean> {
  if (key === FREE_TIER_FLAG) return isFreeTierCapabilityEnabled(orgId);
  if (runtimeDefaultOn(key, process.env)) return true;
  if (key === TEACHER_PROMPT_GENERATOR_FLAG) {
    try {
      const row = await prisma.setting.findUnique({
        where: { name: featureFlagSettingName(TEACHER_PROMPT_GENERATOR_FLAG) },
        select: { value: true },
      });
      return evaluateFeatureFlag(parseFeatureFlagValue(row?.value), orgId);
    } catch (error) {
      console.error('feature_flag_read_failed', {
        key: TEACHER_PROMPT_GENERATOR_FLAG,
        error: buildSafeErrorForLog(error),
      });
      return false;
    }
  }
  if (
    key === DOCUMENT_EDITOR_V2_FLAG ||
    key === EXIT_TICKET_GRADING_V2_FLAG
  ) {
    // Demo/preview defaults are handled by runtimeDefaultOn above.
    try {
      const row = await prisma.setting.findUnique({
        where: { name: featureFlagSettingName(key) },
        select: { value: true },
      });
      const parsed = parseFeatureFlagValue(row?.value);
      return parsed.mode === 'everyone';
    } catch (error) {
      console.error('feature_flag_read_failed', {
        key,
        error: buildSafeErrorForLog(error),
      });
      return false;
    }
  }
  if (
    key === ASSIGNMENT_TYPE_LANDING_V2_FLAG ||
    key === ASSIGNMENT_TYPE_LANDING_THESIS_ESSAY_FLAG ||
    key === ASSIGNMENT_TYPE_LESSON_PLANS_FLAG ||
    key === HOW_TO_TEACH_IT_FLAG
  ) {
    if (isDemoDeployment(process.env)) return true;
    try {
      const row = await prisma.setting.findUnique({
        where: { name: featureFlagSettingName(key) },
        select: { value: true },
      });
      return evaluateFeatureFlag(parseFeatureFlagValue(row?.value), orgId);
    } catch (error) {
      console.error('feature_flag_read_failed', {
        key,
        error: buildSafeErrorForLog(error),
      });
      return false;
    }
  }
  try {
    const row = await prisma.setting.findUnique({
      where: { name: featureFlagSettingName(key) },
      select: { value: true },
    });
    return evaluateFeatureFlag(parseFeatureFlagValue(row?.value), orgId);
  } catch (error) {
    console.error('feature_flag_read_failed', {
      key,
      error: buildSafeErrorForLog(error),
    });
    return false;
  }
}

/** Which of the Lesson Planner review flags are on for this school. */
export async function getLessonPlannerReviewFlags(
  orgId: string | null | undefined
): Promise<LessonPlannerReviewFlags> {
  const [
    intakeV2,
    stackV2,
    deckV2,
    stackPanel,
    planExportV2,
    stackV3,
    share,
    runShow,
    templates,
    deckGallery,
    uploads,
    teachNotes,
    libraryV2,
    uploadPictures,
    teachMySlides,
    refreshMyDeck,
    activeTime,
    writingOverride,
    deckKitV4,
    deckKitV41,
    deckStudio,
    deckChat,
    contextTools,
    foundPictures,
    genreRules,
    progressive,
    coldWrite,
    unitDays,
    oneStarter,
  ] = await Promise.all([
    isFeatureFlagEnabled(LESSON_PLANNER_INTAKE_V2_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_STACK_V2_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_V2_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_STACK_PANEL_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_PLAN_EXPORT_V2_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_STACK_V3_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_SHARE_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_RUN_SHOW_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_TEMPLATES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_GALLERY_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_UPLOADS_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_TEACH_NOTES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_LIBRARY_V2_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_UPLOAD_PICTURES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_TEACH_MY_SLIDES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_REFRESH_MY_DECK_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_ACTIVE_TIME_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_WRITING_OVERRIDE_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_KIT_V4_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_KIT_V41_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_STUDIO_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_DECK_CHAT_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_CONTEXT_TOOLS_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_FOUND_PICTURES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_GENRE_RULES_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_PROGRESSIVE_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_COLD_WRITE_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_UNIT_DAYS_FLAG, orgId),
    isFeatureFlagEnabled(LESSON_PLANNER_ONE_STARTER_FLAG, orgId),
  ]);
  const deckFlags = deckUploadFlags({ uploads, uploadPictures, teachMySlides, refreshMyDeck });
  // The panel shows the stack v2 list; without stack v2 it has nothing to show.
  // The run 3 page builds on stack v2, and the rest build on the run 3 page.
  const v3 = stackV3 && stackV2;
  return {
    intakeV2,
    stackV2,
    deckV2,
    stackPanel: stackPanel && stackV2,
    planExportV2,
    stackV3: v3,
    share: share && v3,
    runShow: runShow && v3,
    templates: templates && v3,
    deckGallery: deckGallery && deckV2,
    uploads,
    teachNotes: teachNotes && v3,
    libraryV2: libraryV2 && v3,
    ...deckFlags,
    activeTime,
    writingOverride: writingOverride && v3,
    // Spec v4 draws the gallery deck, so it needs the gallery deck on.
    deckKitV4: deckKitV4 && deckGallery && deckV2,
    // Spec v4.1 is spec v4 with four changes, so it needs spec v4 on.
    deckKitV41: deckKitV41 && deckKitV4 && deckGallery && deckV2,
    // The studio edits the kit's own layout, so it needs spec v4 on.
    deckStudio: deckStudio && deckKitV4 && deckGallery && deckV2,
    // The chat lives in the studio.
    deckChat: deckChat && deckStudio && deckKitV4 && deckGallery && deckV2,
    // A timeline and a map are drawn by the kit's v4 layout.
    contextTools: contextTools && deckKitV4 && deckGallery && deckV2,
    // Pictures go on the context slides.
    foundPictures: foundPictures && contextTools && deckKitV4 && deckGallery && deckV2,
    // Rules by genre (Nov 28): needs nothing else.
    genreRules,
    // The outline first, and what it finds while it writes (Dec 1): needs nothing else.
    progressive,
    // Cold writes (Dec 9): needs nothing else.
    coldWrite,
    // How many days (Dec 9): asked on the intake v2 card.
    unitDays: unitDays && intakeV2,
    oneStarter,
  };
}

export type LessonPlannerReviewFlags = {
  intakeV2: boolean;
  stackV2: boolean;
  deckV2: boolean;
  /** Brian's run 2 (A7). */
  stackPanel: boolean;
  /** Brian's run 2 (D1, D2). */
  planExportV2: boolean;
  /** Brian's run 3 and the stack page redesign; needs stack v2. */
  stackV3: boolean;
  /** Post to your class, Send this lesson; needs stack v3. */
  share: boolean;
  /** Run the show; needs stack v3. */
  runShow: boolean;
  /** Templates; needs stack v3. */
  templates: boolean;
  /** The gallery deck (Lesson Deck Kit); needs deck v2. */
  deckGallery: boolean;
  /** The teacher's own documents as source material (Oct 21). */
  uploads: boolean;
  /** Stack page v2 (Oct 24 handoff, Part 1); needs stack v3. */
  teachNotes: boolean;
  /** The library redesign (Oct 24 handoff, Part 2); needs stack v3. */
  libraryV2: boolean;
  /** An uploaded deck kept whole with its pictures (Nov 1); needs uploads. */
  uploadPictures: boolean;
  /** "Teach with these slides" (Nov 1); needs uploadPictures. */
  teachMySlides: boolean;
  /** "Refresh into a Yawp! deck" with the teacher's pictures (Nov 1); needs uploadPictures. */
  refreshMyDeck: boolean;
  /** "Planned in" is the time the teacher was working (Nov 3). */
  activeTime: boolean;
  /** The teacher's call on what counts as writing (Nov 4 follow-up); needs stackV3. */
  writingOverride: boolean;
  /** The Lesson Deck Kit, spec v4 (Nov 6); needs deckGallery. */
  deckKitV4: boolean;
  /** The Lesson Deck Kit, spec v4.1 (Nov 11); needs deckKitV4. */
  deckKitV41: boolean;
  /** The deck studio: edit on the slide (Nov 19); needs deckKitV4. */
  deckStudio: boolean;
  /** Ask Yawp! in the deck studio (Nov 19); needs deckStudio. */
  deckChat: boolean;
  /** Timelines and maps for introducing a text (Nov 19); needs deckKitV4. */
  contextTools: boolean;
  /** Pictures that belong (Nov 21); needs contextTools. */
  foundPictures: boolean;
  /** Rules for every lesson, plus its genre's own set (Nov 28). */
  genreRules: boolean;
  /** The outline first, and what it finds while it writes (Dec 1). */
  progressive: boolean;
  /** Cold writes, with the tutor off (Dec 9). */
  coldWrite: boolean;
  /** Ask how many days a unit runs (Dec 9); needs intakeV2. */
  unitDays: boolean;
  /** One class starter, two more on request (Dec 9). */
  oneStarter: boolean;
};

/** Yawp! Lesson Planner for teachers at the given school. */
export async function isLessonPlannerEnabled(
  orgId: string | null | undefined
): Promise<boolean> {
  return isFeatureFlagEnabled(LESSON_PLANNER_FLAG, orgId);
}

/** Teacher's Lounge community board for teachers at the given school. */
export function isLoungeCommunityEnabled(
  orgId: string | null | undefined
): Promise<boolean> {
  return isFeatureFlagEnabled(LOUNGE_COMMUNITY_FLAG, orgId);
}

/**
 * Whether Free Tier is live for public/anonymous routes. Only `everyone`
 * counts as on; `targeted` is off for anonymous `/free` routes because there
 * is no school context. Demo and PR previews default on.
 */
export async function isFreeTierEnabled(
  { throwOnError = false }: { throwOnError?: boolean } = {}
): Promise<boolean> {
  if (isNonProductionDefaultOnDeployment(process.env)) return true;
  try {
    const row = await prisma.setting.findUnique({
      where: { name: featureFlagSettingName(FREE_TIER_FLAG) },
      select: { value: true },
    });
    return isFreeTierGloballyEnabled(parseFeatureFlagValue(row?.value));
  } catch (error) {
    // Personalized status checks must distinguish a failed read from flag off.
    if (throwOnError) throw error;
    console.error('feature_flag_read_failed', {
      key: FREE_TIER_FLAG,
      error: buildSafeErrorForLog(error),
    });
    return false;
  }
}

/** Every registered flag with its current state. */
export async function listFeatureFlags(): Promise<FeatureFlagState[]> {
  const rows = await prisma.setting.findMany({
    where: { name: { in: FEATURE_FLAG_KEYS.map(featureFlagSettingName) } },
    select: { name: true, value: true, description: true, updatedAt: true },
  });
  const byName = new Map(rows.map((row) => [row.name, row]));
  return FEATURE_FLAG_KEYS.map((key) =>
    applyRuntimeOverrides(stateFor(key, byName.get(featureFlagSettingName(key)) ?? null))
  );
}

/** The given organization ids that do not exist, in one query. */
export async function findUnknownOrganizationIds(
  orgIds: readonly string[]
): Promise<string[]> {
  const unique = [...new Set(orgIds)];
  if (unique.length === 0) return [];
  const rows = await prisma.organization.findMany({
    where: { id: { in: unique } },
    select: { id: true },
  });
  const known = new Set(rows.map((row) => row.id));
  return unique.filter((id) => !known.has(id));
}

/**
 * Set a flag to off, everyone, or a list of schools. Upserts only the flag's
 * own Setting row; nothing a feature stored is touched either way. Callers
 * validate that targeted schools exist.
 */
export async function setFeatureFlag(
  key: FeatureFlagKey,
  next: FeatureFlagValueInput,
  operatorEmail: string,
  audit: {
    source?: 'web_admin' | 'internal_api';
    actorUserId?: string | null;
    reason?: string | null;
  } = {}
): Promise<{
  flag: FeatureFlagState;
  previous: FeatureFlagValue;
  changed: boolean;
}> {
  const name = featureFlagSettingName(key);
  const existing = await prisma.setting.findUnique({
    where: { name },
    select: { value: true },
  });
  const previous = parseFeatureFlagValue(existing?.value);
  const normalized = normalizeFeatureFlagValue(next.mode, next.orgIds);
  const value = serializeFeatureFlagValue(normalized);
  const description = `${LAST_CHANGED_BY_PREFIX}${operatorEmail}`;
  const row = await prisma.setting.upsert({
    where: { name },
    create: { name, value, valueType: 'json', description },
    update: { value, valueType: 'json', description, updatedAt: new Date() },
    select: { name: true, value: true, description: true, updatedAt: true },
  });
  const changed = !sameFeatureFlagValue(previous, normalized);
  await writeAdminConfigAudit({
    actorUserId: audit.actorUserId,
    actorEmail: operatorEmail,
    source: audit.source ?? 'internal_api',
    entityType: 'feature_flag',
    entityKey: key,
    action: 'set',
    before: previous,
    after: normalized,
    reason: audit.reason,
  });
  return {
    flag: stateFor(key, row),
    previous,
    changed,
  };
}

