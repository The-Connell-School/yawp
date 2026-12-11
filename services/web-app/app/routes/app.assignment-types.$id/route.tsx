import { loungeViewerOrNull } from '~/domain/lounge/access.server';
import { NEW_ASSIGNMENT_PARAM } from '~/domain/assignment-types/exit-ticket-builder-href';
import { getSharePromptForViewer } from '~/domain/lounge/lounge.server';
import { LOUNGE_SHARE_PARAM } from '~/domain/lounge/shares';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type LoaderFunctionArgs,
  data as dataResponse,
  type ActionFunctionArgs,
  Form,
} from 'react-router';
import { Link, useFetcher, useLoaderData, useNavigate, useNavigation, useSearchParams } from 'react-router';
import { ChevronDownIcon } from 'lucide-react';
import { DocumentLink } from '~/components/document-link.js';
import { GeneralErrorBoundary } from '~/components/error-boundary';
import { CaretLeftIcon } from '~/components/icons';
import { NoDataPlaceholder } from '~/components/no-data-placeholder.js';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion';
import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import { useUser } from '~/hooks/useUser.js';
import { useRouteLoaderData } from 'react-router';
import type { Route as RootRoute } from '../../+types/root';
import {
  createDocumentForAssignmentType,
  DocumentCreationError,
  documentCreationErrorTextForClient,
} from '~/domain/documents.server';
import { listApHistoryLibraryEntries } from '~/domain/ap-history/library.server';
import { listSavedThesisPrompts } from '~/domain/thesis-prompts/saved-prompts.server';
import { listSavedDailyPagesPrompts } from '~/domain/daily-pages-prompts/saved-prompts.server';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';
import { stripUnreleasedGradeFromSubmissionSummaries } from '~/domain/submissions/student-submission-grade-visibility.server';
import {
  getAvailableAssignmentTypesForScopes,
  isAssignmentTypeAvailableForAnyScope,
  type AssignmentTypeAccessScope,
} from '~/utils/assignment-type-access.server';
import { loadAssignmentCreationQuotasForTypes } from '~/utils/assignment-quota.server';
import { resolveAssignmentTypeGradingConfig } from '~/domain/assignment-types/assignment-type-grading-config.server';
import {
  SOURCE_PACKETS_FLAG,
  THESIS_ESSAY_DECKS_FLAG,
} from '~/domain/feature-flags/feature-flags';
import { sourcePacketLibraryForKind } from '~/domain/source-packets/library';
import { sourcePacketAssignmentPrompt } from '~/domain/source-packets/source-packet';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { ThesisDeckLinks } from '~/components/thesis-essay-decks/thesis-deck-links';
import {
  HowToTeachLockMessageProvider,
  howToTeachLockMessage,
} from '~/components/free-tier/site-license-how-to-teach-lock';
import {
  DAY_ONE_DECK,
  deckForModuleTitle,
  type ThesisDeckLink,
} from '~/domain/thesis-essay-decks/thesis-essay-decks';
import { availableDeckLinks } from '~/domain/thesis-essay-decks/thesis-essay-decks.server';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { isRetiredApHistoryAssignmentType } from '~/utils/retired-ap-history-access.server';
import { prisma } from '~/utils/db.server';
import { redirectWithToast } from '~/utils/toast.server';
import { AboutDailyPages } from './about-daily-pages/about-daily-pages';
import { ApHistoryLibrary } from './ap-history-library';
import { ApPromptsLibrary } from './ap-history/ap-prompts-library';
import { ApHistoryGradingBreakdown } from './ap-history/grading-breakdown';
import { ApHistoryTeacherDirections } from './ap-history/teacher-directions';
import {
  CreateCustomApHistorySheet,
  type CustomEssayType,
} from './ap-history/create-custom-sheet';
import { AP_LANG_TILE_IMAGE_SRC } from '~/domain/ap-lang/dashboard-tile';
import { AssignmentCreationSheet } from '~/components/assignments/assignment-creation-sheet';
import { useNavigateToNewAssignmentPage } from '~/domain/free-tier/navigate-to-new-assignment-page';
import { exitTicketSheetPropsFromPrefill } from './exit-ticket-sheet-props';
import { DailyPagesPromptGenerator } from './prompts-library/daily-pages-prompt-generator';
import { ShortFormPromptGenerator } from './short-form-prompts-library/short-form-prompt-generator';
import { ExitTicketPromptGenerator } from './exit-ticket-prompt-generator/exit-ticket-prompt-generator';
import { ActPromptsLibrary } from './act-prompts-library/act-prompts-library';
import { ApLangArgumentLibrary } from './ap-lang-argument-library/ap-lang-argument-library';
import { AP_LANG_ARGUMENT_PROMPTS } from '~/domain/ap-lang/argument-prompts';
import {
  LIBRARY_ENTRY_PARAM,
  libraryEntrySelection,
} from '~/domain/ap-lang/library-entry';
import {
  AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND,
  isApLangAssignmentTypeKind,
} from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { AP_LANG_PRACTICE_FLAG } from '~/domain/feature-flags/feature-flags';
import { SourcePacketLibrary } from './source-packet-library/source-packet-library';
import type { ActPrompt } from './act-prompts-library/data';
import actPromptsRaw from './act-prompts-library/prompts.json';
import { ACT_WRITING_ASSIGNMENT_TYPE_KIND } from '~/domain/assignment-types/act-writing-assignment-type';
import type { GeneratedExitTicketOption } from './exit-ticket-prompt-generator/prompt-generator';
import { isTeacherPromptGeneratorEnabled } from '~/domain/teacher-prompt-generator/gate.server';
import { isExitTicketBuilderV3Enabled } from '~/domain/assignment-types/exit-ticket-builder-v3-gate.server';
import { isExitTicketGradingV2RolloutEnabled } from '~/domain/assignment-types/exit-ticket-grading-v2-gate.server';
import { isHowToTeachItEnabled } from '~/domain/assignment-types/how-to-teach-it.server';
import {
  normalizeTeachLink,
  showHowToTeachIt,
} from '~/domain/assignment-types/how-to-teach-it';
import { PromptsLibrary } from './prompts-library/prompts-library';
import { TeacherDirections } from './prompts-library/teacher-directions';
import { AboutExitTicket } from './about-exit-ticket/about-exit-ticket';
import { HowToTeachIt } from './how-to-teach-it/how-to-teach-it';
import { isExitTicketAssignmentType } from '~/domain/assignment-types/exit-ticket';
import {
  includesThesisPromptLibrary,
  resolvePromptLibraryVariant,
  usesOpenEndedLibrary,
  usesShortFormLibrary,
  type OpenEndedPromptLibraryVariant,
} from './prompts-library/library-variant';
import { ShortFormPromptsLibrary } from './short-form-prompts-library/short-form-prompts-library';
import {
  applyFilters as applyShortFormFilters,
  buildFacets as buildShortFormFacets,
  buildOptionCounts as buildShortFormOptionCounts,
  deriveTitleFromPrompt,
  readFilters as readShortFormFilters,
  savedPromptToLibraryEntry as savedShortFormPromptToLibraryEntry,
  toLibraryEntries as toShortFormLibraryEntries,
  type ShortFormPrompt,
} from './short-form-prompts-library/data';
import shortFormPromptsRaw from './short-form-prompts-library/prompts.json';
import {
  type CognitiveMove,
  COLLECTION_ORDER,
  FACET_KEYS,
  type FacetValues,
  type GradeBand,
  type LibraryEntry,
  type LibraryPrompt,
  type OptionCounts,
  type PromptSeriousness,
  type PromptType,
  savedPromptToLibraryEntry,
  toLibraryEntries,
} from './prompts-library/data';
import promptsRaw from './prompts-library/prompts.json';
import { FROM_LESSON_PARAM } from '~/domain/lesson-planner/daily-pages-block';
import { BACK_PARAM, FROM_PIECE_PARAM, lessonBackHref, lessonMadeHref } from '~/domain/lesson-planner/stack-create-link';
import {
  EXIT_TICKET_PARAMS,
  readExitTicketPrefill,
  type ExitTicketPrefill,
} from '~/domain/lesson-planner/exit-ticket-block';
import { ThesisPromptsLibrary } from './thesis-prompts-library/thesis-prompts-library';
import { ThesisPromptGenerator } from './thesis-prompts-library/thesis-prompt-generator';
import { ThesisTeacherDirections } from './thesis-prompts-library/thesis-teacher-directions';
import {
  applyFilters as applyThesisFilters,
  buildFacets as buildThesisFacets,
  buildOptionCounts as buildThesisOptionCounts,
  readFilters as readThesisFilters,
  savedPromptToLibraryEntry as savedThesisPromptToLibraryEntry,
  toLibraryEntries as toThesisLibraryEntries,
  type ThesisPrompt,
} from './thesis-prompts-library/data';
import thesisPromptsRaw from './thesis-prompts-library/prompts.json';
import { getGrammarGradingAssignmentTypeIds } from '~/domain/assignment-types/assignment-type-grading-config.server';
import { isThesisDrivenEssayTitle } from '~/domain/assignment-types/thesis-driven-essay';
import { SeeHowItWorksLink } from '~/components/how-it-works/guide';
import { assignmentTypeHasHowItWorksGuide } from '~/domain/assignment-types/assignment-type-how-it-works';
import { assignmentTypeTourVariant } from '~/domain/guided-tours/tours';
import { assignmentTypeMatchesSiteLicenseLockedTile } from '~/domain/free-tier/site-license-locked-assignment-tiles';
import { useTeachingAccess } from '~/components/free-tier/teaching-access-context';
import { wrapPreviewAssignmentCreationControl } from '~/components/free-tier/preview-assignment-creation-control';
import { getAssignmentTypeLandingFlags } from '~/domain/assignment-types/landing-page-gate.server';
import { findThesisEssayCourse, tutorialHrefs } from '~/domain/teacher-trainings/thesis-essay-course.server';
import {
  LandingDescription,
  LandingSections,
} from './landing-copy/assignment-type-landing';
import {
  enabledLandingPageKey,
  landingPageFor,
  landingPageHeading,
  LANDING_PAGES,
  resolveLandingPageKey,
} from './landing-copy/content';

/** How the Lesson Planner hands a written warm-up to this page. */
const NEW_PROMPT_PARAM = 'newPrompt';

const ALL_PROMPTS = toLibraryEntries(promptsRaw as LibraryPrompt[]);
const ALL_THESIS_PROMPTS = toThesisLibraryEntries(
  thesisPromptsRaw as ThesisPrompt[]
);
const ALL_SHORT_FORM_PROMPTS = toShortFormLibraryEntries(
  shortFormPromptsRaw as ShortFormPrompt[]
);
const ALL_ACT_PROMPTS = actPromptsRaw as ActPrompt[];
const SERIOUSNESS_ORDER: PromptSeriousness[] = [
  'playful',
  'light',
  'moderate',
  'serious',
  'heavy',
];
const GRADE_ORDER: GradeBand[] = ['9', '10', '11', '12'];

type AssignmentTypeDetailRow = {
  id: string;
  title: string;
  description: string | null;
  kind: string | null;
  rubric: { name: string } | null;
  systemKey: string | null;
  collaborationSupported: boolean;
  image: { id: string } | null;
  assignmentModules: Array<{
    id: string;
    title: string;
    description: string | null;
    position: number;
    lessonUrl: string | null;
    tutorialVideoUrl: string | null;
  }>;
};

type TeacherClassScopeRow = {
  id: string;
  school: { id: string; organizationId: string };
};

function buildAssignmentTypeScopes({
  organizationId,
  teacherProfileId,
  teacherClasses,
}: {
  organizationId: string;
  teacherProfileId?: string | null;
  teacherClasses: TeacherClassScopeRow[];
}): AssignmentTypeAccessScope[] {
  if (!teacherProfileId || teacherClasses.length === 0) {
    return [{ organizationId, teacherProfileId }];
  }

  return teacherClasses.map((klass) => ({
    organizationId: klass.school.organizationId,
    schoolId: klass.school.id,
    teacherProfileId,
  }));
}

function buildFacets(prompts: LibraryEntry[]): FacetValues {
  const themes = new Set<string>();
  const textsOrUnits = new Set<string>();
  const cognitiveMoves = new Set<CognitiveMove>();
  const types = new Set<PromptType>();
  const seriousness = new Set<PromptSeriousness>();
  const gradeBands = new Set<GradeBand>();

  for (const prompt of prompts) {
    prompt.themes.forEach((theme) => themes.add(theme));
    prompt.textsOrUnits.forEach((textOrUnit) => textsOrUnits.add(textOrUnit));
    prompt.cognitiveMoves.forEach((move) => cognitiveMoves.add(move));
    if (prompt.type) types.add(prompt.type);
    if (prompt.seriousness) seriousness.add(prompt.seriousness);
    prompt.gradeBands.forEach((gradeBand) => gradeBands.add(gradeBand));
  }

  return {
    // Both collections are always offered, even when the teacher has saved
    // nothing yet — "My prompts" has to be visible to be discovered.
    collections: [...COLLECTION_ORDER],
    themes: [...themes].sort(),
    textsOrUnits: [...textsOrUnits].sort(),
    cognitiveMoves: [...cognitiveMoves].sort(),
    types: [...types].sort(),
    seriousness: SERIOUSNESS_ORDER.filter((value) => seriousness.has(value)),
    gradeBands: GRADE_ORDER.filter((value) => gradeBands.has(value)),
  };
}

function buildOptionCounts(prompts: LibraryEntry[]): OptionCounts {
  const counts: OptionCounts = {
    // Seeded so an empty collection still reports a count of 0.
    collections: Object.fromEntries(
      COLLECTION_ORDER.map((collection) => [collection, 0])
    ),
    themes: {},
    textsOrUnits: {},
    cognitiveMoves: {},
    types: {},
    seriousness: {},
    gradeBands: {},
  };
  const bump = (bucket: Record<string, number>, key: string) => {
    bucket[key] = (bucket[key] ?? 0) + 1;
  };

  for (const prompt of prompts) {
    bump(counts.collections, prompt.collection);
    prompt.themes.forEach((theme) => bump(counts.themes, theme));
    prompt.textsOrUnits.forEach((textOrUnit) =>
      bump(counts.textsOrUnits, textOrUnit)
    );
    prompt.cognitiveMoves.forEach((move) => bump(counts.cognitiveMoves, move));
    if (prompt.type) bump(counts.types, prompt.type);
    if (prompt.seriousness) bump(counts.seriousness, prompt.seriousness);
    prompt.gradeBands.forEach((gradeBand) =>
      bump(counts.gradeBands, gradeBand)
    );
  }

  return counts;
}

type LibraryFilters = {
  q: string;
  collections: Set<string>;
  themes: Set<string>;
  textsOrUnits: Set<string>;
  cognitiveMoves: Set<string>;
  types: Set<string>;
  seriousness: Set<string>;
  gradeBands: Set<string>;
};

function readFilters(url: URL): LibraryFilters {
  const readSet = (key: string) =>
    new Set(url.searchParams.get(key)?.split(',').filter(Boolean) ?? []);

  return {
    q: (url.searchParams.get(FACET_KEYS.search) ?? '').trim().toLowerCase(),
    collections: readSet(FACET_KEYS.collections),
    themes: readSet(FACET_KEYS.themes),
    textsOrUnits: readSet(FACET_KEYS.textsOrUnits),
    cognitiveMoves: readSet(FACET_KEYS.cognitiveMoves),
    types: readSet(FACET_KEYS.types),
    seriousness: readSet(FACET_KEYS.seriousness),
    gradeBands: readSet(FACET_KEYS.gradeBands),
  };
}

function applyFilters(
  prompts: LibraryEntry[],
  filters: LibraryFilters
): LibraryEntry[] {
  return prompts.filter((prompt) => {
    if (
      filters.collections.size &&
      !filters.collections.has(prompt.collection)
    ) {
      return false;
    }
    if (
      filters.themes.size &&
      !prompt.themes.some((theme) => filters.themes.has(theme))
    ) {
      return false;
    }
    if (
      filters.textsOrUnits.size &&
      !prompt.textsOrUnits.some((textOrUnit) =>
        filters.textsOrUnits.has(textOrUnit)
      )
    ) {
      return false;
    }
    if (
      filters.cognitiveMoves.size &&
      !prompt.cognitiveMoves.some((move) => filters.cognitiveMoves.has(move))
    ) {
      return false;
    }
    // A saved prompt only carries the tags the generator gave it, so an untagged
    // facet filters it out rather than matching a missing value.
    if (
      filters.types.size &&
      (!prompt.type || !filters.types.has(prompt.type))
    ) {
      return false;
    }
    if (
      filters.seriousness.size &&
      (!prompt.seriousness || !filters.seriousness.has(prompt.seriousness))
    ) {
      return false;
    }
    if (
      filters.gradeBands.size &&
      !prompt.gradeBands.some((gradeBand) => filters.gradeBands.has(gradeBand))
    ) {
      return false;
    }
    if (filters.q && !prompt.prompt.toLowerCase().includes(filters.q)) {
      return false;
    }
    return true;
  });
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);

  const [documents, archivedDocuments, teacherClasses] = await Promise.all([
    prisma.document.findMany({
      orderBy: { createdAt: 'desc' },
      where: {
        membershipId: profile.id,
        deletedAt: null,
        archivedAt: null,
        assignmentModuleSessions: {
          some: { assignmentModule: { assignmentTypeId: params.id } },
        },
      },
      include: {
        assignmentModuleSessions: {
          take: 1,
          orderBy: { assignmentModule: { position: 'desc' } },
          include: { assignmentModule: true },
        },
        submissions: {
          where: { archivedAt: null, unsubmittedAt: null },
          orderBy: { submittedAt: 'desc' },
          select: {
            id: true,
            score: true,
            overallScore: true,
            numericPercentage: true,
            letterGrade: true,
            releasedAt: true,
            submittedAt: true,
          },
        },
      },
    }),
    prisma.document.findMany({
      orderBy: { archivedAt: 'desc' },
      where: {
        membershipId: profile.id,
        deletedAt: null,
        archivedAt: { not: null },
        assignmentModuleSessions: {
          some: { assignmentModule: { assignmentTypeId: params.id } },
        },
      },
      include: {
        assignmentModuleSessions: {
          take: 1,
          orderBy: { assignmentModule: { position: 'desc' } },
          include: { assignmentModule: true },
        },
        submissions: {
          where: { archivedAt: null, unsubmittedAt: null },
          orderBy: { submittedAt: 'desc' },
          select: {
            id: true,
            score: true,
            overallScore: true,
            numericPercentage: true,
            letterGrade: true,
            releasedAt: true,
            submittedAt: true,
          },
        },
      },
    }),
    profile.role === 'TEACHER'
      ? prisma.class.findMany({
          where: {
            teachers: { some: { id: profile.id } },
            isArchived: false,
          },
          select: {
            id: true,
            grade: true,
            period: true,
            title: true,
            school: { select: { id: true, organizationId: true } },
            teachers: { select: { id: true } },
          },
          orderBy: [{ grade: 'asc' }, { period: 'asc' }],
        })
      : [],
  ]);

  const assignmentTypes =
    await getAvailableAssignmentTypesForScopes<AssignmentTypeDetailRow>({
      scopes: buildAssignmentTypeScopes({
        organizationId: profile.organization.id,
        teacherProfileId: profile.id,
        teacherClasses,
      }),
      select: {
        id: true,
        title: true,
        description: true,
        kind: true,
        rubric: { select: { name: true } },
        systemKey: true,
        collaborationSupported: true,
        image: { select: { id: true } },
        assignmentModules: {
          where: { deletedAt: null },
          select: {
            id: true,
            title: true,
            description: true,
            position: true,
            lessonUrl: true,
            tutorialVideoUrl: true,
          },
          orderBy: { position: 'asc' },
        },
      },
      orderBy: { position: 'asc' },
    });
  let assignmentType =
    assignmentTypes.find((type) => type.id === params.id) ?? null;
  let siteLicenseBrowse = false;

  if (
    !assignmentType &&
    profile.role === 'TEACHER' &&
    profile.organization.plan === 'FREE_CLASSROOM'
  ) {
    const direct = await prisma.assignmentType.findFirst({
      where: { id: params.id, archivedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        kind: true,
        rubric: { select: { name: true } },
        systemKey: true,
        collaborationSupported: true,
        ownerOrgId: true,
        ownerMembershipId: true,
        image: { select: { id: true } },
        assignmentModules: {
          where: { deletedAt: null },
          select: {
            id: true,
            title: true,
            description: true,
            position: true,
            lessonUrl: true,
            tutorialVideoUrl: true,
          },
          orderBy: { position: 'asc' },
        },
      },
    });
    if (
      direct &&
      assignmentTypeMatchesSiteLicenseLockedTile(direct)
    ) {
      const { ownerOrgId: _ownerOrgId, ownerMembershipId: _ownerMembershipId, ...row } =
        direct;
      assignmentType = row;
      siteLicenseBrowse = true;
    }
  }

  if (!assignmentType) {
    const direct = await prisma.assignmentType.findUnique({
      where: { id: params.id },
      select: { systemKey: true },
    });
    if (isRetiredApHistoryAssignmentType(direct?.systemKey)) {
      throw new Response(null, { status: 404 });
    }
    return redirectWithToast('/app', {
      type: 'error',
      description: 'Assignment type not found',
    });
  }

  if (
    !siteLicenseBrowse &&
    profile.role === 'TEACHER' &&
    profile.organization.plan === 'FREE_CLASSROOM'
  ) {
    const owners = await prisma.assignmentType.findUnique({
      where: { id: assignmentType.id },
      select: {
        title: true,
        kind: true,
        systemKey: true,
        ownerOrgId: true,
        ownerMembershipId: true,
      },
    });
    siteLicenseBrowse = Boolean(
      owners && assignmentTypeMatchesSiteLicenseLockedTile(owners)
    );
  }

  if (assignmentType.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY) {
    throw new Response(null, { status: 404 });
  }

  const { assignmentTypeHomeTeachingLocked } = await import(
    '~/domain/free-tier/locked-preview-assignment-type-home.server'
  );
  const teachingLocked = await assignmentTypeHomeTeachingLocked(userId);

  // Class Starter and Daily Pages share the open-ended prompt library; which
  // of the two this is decides the directions shown above it.
  const promptLibraryVariant = resolvePromptLibraryVariant({
    title: assignmentType.title,
    kind: assignmentType.kind,
  });
  const isTeacher = profile.role === "TEACHER";
  // Class Starter reads the freewrite corpus; Daily Pages reads the short-form
  // one, whose prompts always ask for the backing its rubric grades.
  const showsOpenEndedLibrary =
    isTeacher && usesOpenEndedLibrary(promptLibraryVariant);
  const showsShortFormLibrary =
    isTeacher && usesShortFormLibrary(promptLibraryVariant);
  const isThesisEssay = isThesisDrivenEssayTitle(assignmentType.title);
  // Brian's teacher-facing landing page, behind its flags. Null keeps the old
  // page: students, school-authored types, and every type while it is off.
  const landingFlags = isTeacher
    ? await getAssignmentTypeLandingFlags(profile.organization.id)
    : null;
  const landingPageKey = landingFlags
    ? enabledLandingPageKey(resolveLandingPageKey(assignmentType), landingFlags)
    : null;
  // How to Teach It's "Watch tutorial" links (Brian, Nov 6): each lesson's
  // video from the Teachers' Lounge course, played on this type's own
  // tutorial page, for the lessons whose module this teacher can reach.
  const landingVideos =
    landingPageKey !== null
      ? tutorialHrefs(assignmentType.id, await findThesisEssayCourse(profile.id))
      : {};
  // Pre-Writing reuses the Thesis-Driven Essay library on its new page: the
  // same prompt carries students through Pre-Writing and then Thesis Statement.
  const showsThesisLibrary = includesThesisPromptLibrary({
    isTeacher,
    isThesisEssay,
    kind: assignmentType.kind,
    landingLibrary:
      landingPageKey !== null ? LANDING_PAGES[landingPageKey].library : null,
  });
  const isApHistory =
    assignmentType.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY;
  // "My prompts": prompts this teacher generated and kept, shown in the same
  // library alongside the fixed corpus and filterable on their own.
  const savedPrompts = showsOpenEndedLibrary
    ? await listSavedDailyPagesPrompts({
        membershipId: profile.id,
        assignmentTypeId: assignmentType.id,
      })
    : [];
  const libraryEntries = showsOpenEndedLibrary
    ? [...savedPrompts.map(savedPromptToLibraryEntry), ...ALL_PROMPTS]
    : [];
  const promptLibrary =
    showsOpenEndedLibrary && promptLibraryVariant !== null
      ? {
          prompts: applyFilters(
            libraryEntries,
            readFilters(new URL(request.url))
          ),
          facets: buildFacets(libraryEntries),
          optionCounts: buildOptionCounts(libraryEntries),
          totalCount: libraryEntries.length,
          variant: promptLibraryVariant as OpenEndedPromptLibraryVariant,
        }
      : null;

  // "My prompts" comes from the same saved-prompt store either way: they are
  // this teacher's prompts for this assignment type, and which corpus is on
  // screen does not change whose they are. The store records no title, so one
  // is derived for the short-form library's row heading.
  const savedShortFormPrompts = showsShortFormLibrary
    ? await listSavedDailyPagesPrompts({
        membershipId: profile.id,
        assignmentTypeId: assignmentType.id,
      })
    : [];
  const shortFormEntries = showsShortFormLibrary
    ? [
        ...savedShortFormPrompts.map((saved) =>
          savedShortFormPromptToLibraryEntry({
            id: saved.id,
            title: deriveTitleFromPrompt(saved.prompt),
            prompt: saved.prompt,
            savedAt: saved.savedAt,
          })
        ),
        ...ALL_SHORT_FORM_PROMPTS,
      ]
    : [];
  const shortFormPromptLibrary = showsShortFormLibrary
    ? {
        prompts: applyShortFormFilters(
          shortFormEntries,
          readShortFormFilters(new URL(request.url))
        ),
        facets: buildShortFormFacets(shortFormEntries),
        optionCounts: buildShortFormOptionCounts(shortFormEntries),
        totalCount: shortFormEntries.length,
      }
    : null;
  // "My prompts": prompts this teacher generated and kept, shown in the same
  // library alongside the fixed corpus and filterable on their own.
  const savedThesisPrompts =
    showsThesisLibrary
      ? await listSavedThesisPrompts({
          membershipId: profile.id,
          assignmentTypeId: assignmentType.id,
        })
      : [];
  const thesisLibraryEntries =
    showsThesisLibrary
      ? [
          ...savedThesisPrompts.map(savedThesisPromptToLibraryEntry),
          ...ALL_THESIS_PROMPTS,
        ]
      : [];
  const thesisPromptLibrary =
    showsThesisLibrary
      ? {
          prompts: applyThesisFilters(
            thesisLibraryEntries,
            readThesisFilters(new URL(request.url))
          ),
          facets: buildThesisFacets(thesisLibraryEntries),
          optionCounts: buildThesisOptionCounts(thesisLibraryEntries),
          totalCount: thesisLibraryEntries.length,
        }
      : null;
  // Each lesson's slide deck, hung off the step it teaches (#452). Only the
  // decks whose files exist, so a lesson whose deck isn't built yet shows none.
  const thesisDecks =
    profile.role === 'TEACHER' &&
    isThesisEssay &&
    !siteLicenseBrowse &&
    !teachingLocked &&
    (await isFeatureFlagEnabled(THESIS_ESSAY_DECKS_FLAG, profile.organization.id))
      ? buildThesisDecks(assignmentType.assignmentModules, `/app/assignment-types/${assignmentType.id}`)
      : null;
  const enabledTeacherClassIds =
    profile.role === 'TEACHER'
      ? new Set(teacherClasses.map((klass) => klass.id))
      : new Set<string>();
  const assignmentEnabledTeacherClasses =
    profile.role === 'TEACHER' ? teacherClasses : [];
  // Original prompts in the ACT format (Brian, Dec 10), for teachers.
  const actPromptLibrary =
    isTeacher && assignmentType.kind === ACT_WRITING_ASSIGNMENT_TYPE_KIND
      ? { prompts: ALL_ACT_PROMPTS }
      : null;
  // AP Lang Argument has no sources: exam-style prompts only (Dec 10).
  const apLangArgumentLibrary =
    isTeacher && assignmentType.kind === AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND
      ? { prompts: AP_LANG_ARGUMENT_PROMPTS }
      : null;
  // AP Lang essay pages go back to the AP Lang homepage (Brian, Dec 11).
  const backToApLang =
    isApLangAssignmentTypeKind(assignmentType.kind) &&
    (await isFeatureFlagEnabled(AP_LANG_PRACTICE_FLAG, profile.organization.id));
  // Types with sources (AP Lang Synthesis first): we keep the packets; teachers
  // pick one and it is copied onto the assignment. Behind source_packets.
  const sourcePacketsForKind = sourcePacketLibraryForKind(assignmentType.kind);
  const sourcePacketLibrary =
    isTeacher &&
    sourcePacketsForKind.length > 0 &&
    (await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, profile.organization.id))
      ? { packets: sourcePacketsForKind }
      : null;
  let apHistoryLibrary = null;
  if (isApHistory) {
    if (profile.role === 'TEACHER' && assignmentEnabledTeacherClasses.length > 0) {
      apHistoryLibrary = {
        mode: 'teacher' as const,
        entries: await listApHistoryLibraryEntries(assignmentType.id),
        teacherClasses: assignmentEnabledTeacherClasses,
      };
    }
  }

  // Whether this type's rubric grades grammar, so the creation sheet knows
  // whether the teacher's grammar-grading toggle is worth offering.
  const assignmentTypeGradesGrammar = (
    await getGrammarGradingAssignmentTypeIds([assignmentType.id])
  ).has(assignmentType.id);

  const sanitizeDocumentListForStudents = <
    T extends {
      submissions: Array<
        { releasedAt?: Date | string | null } & Record<string, unknown>
      >;
    },
  >(
    rows: T[]
  ) =>
    rows.map((document) => ({
      ...document,
      submissions: stripUnreleasedGradeFromSubmissionSummaries(
        document.submissions
      ),
    }));

  const isStudent = profile.role === 'STUDENT';
  const assignmentCreationAvailability = isTeacher
    ? (await loadAssignmentCreationQuotasForTypes(profile.organization, [
        assignmentType,
      ])).get(assignmentType.id) ?? {}
    : {};

  // A teacher arriving from "Use in my class" in the Teacher's Lounge: hand
  // the shared prompt to the creation sheet. Only when they can see the share
  // and it is for this assignment type; otherwise the link is ignored.
  const loungeShareId = new URL(request.url).searchParams.get(LOUNGE_SHARE_PARAM);
  let loungeSharePrompt: string | null = null;
  if (loungeShareId && isTeacher) {
    const loungeViewer = await loungeViewerOrNull(userId, profile);
    loungeSharePrompt = loungeViewer
      ? await getSharePromptForViewer(loungeViewer, loungeShareId, assignmentType.id)
      : null;
  }
  const teacherPromptGeneratorEnabled =
    isTeacher
      ? await isTeacherPromptGeneratorEnabled(profile.organization.id)
      : false;
  const exitTicketBuilderV3Enabled = isTeacher
    ? await isExitTicketBuilderV3Enabled(profile.organization.id)
    : false;
  // The revised builder ships with the Grading Assistant it was written for.
  const exitTicketRevisedBuilderEnabled = isTeacher
    ? await isExitTicketGradingV2RolloutEnabled()
    : false;
  const howToTeachItEnabled = isTeacher
    ? await isHowToTeachItEnabled(profile.organization.id)
    : false;

  return dataResponse({
    loungeSharePrompt,
    assignmentType: {
      ...assignmentType,
      // Admin-typed links: only http(s) and in-app paths reach an href.
      assignmentModules: assignmentType.assignmentModules.map((module) => ({
        ...module,
        lessonUrl: normalizeTeachLink(module.lessonUrl),
        tutorialVideoUrl: normalizeTeachLink(module.tutorialVideoUrl),
      })),
    },
    assignmentCreationAvailability,
    assignmentTypeGradesGrammar,
    documents: isStudent
      ? sanitizeDocumentListForStudents(documents)
      : documents,
    archivedDocuments: isStudent
      ? sanitizeDocumentListForStudents(archivedDocuments)
      : archivedDocuments,
    teacherClasses: assignmentEnabledTeacherClasses,
    promptLibrary,
    shortFormPromptLibrary,
    thesisPromptLibrary,
    actPromptLibrary,
    apLangArgumentLibrary,
    backToApLang,
    sourcePacketLibrary,
    thesisDecks,
    apHistoryLibrary,
    // Teacher-facing guidance, so it follows the same role gate the other
    // assignment types' directions do.
    showAboutExitTicket:
      profile.role === 'TEACHER' &&
      isExitTicketAssignmentType(assignmentType),
    teacherPromptGeneratorEnabled,
    landingPageKey,
    landingVideos,
    exitTicketBuilderV3Enabled,
    exitTicketRevisedBuilderEnabled,
    howToTeachItEnabled,
    siteLicenseBrowse,
    teachingLocked,
    // Waiting on approval or site-license only: How to Teach It shows, locked.
    howToTeachAssetsLocked: siteLicenseBrowse || teachingLocked,
  });
}
export async function action({ request, params }: ActionFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  const teacherClasses =
    profile.role === 'TEACHER'
      ? await prisma.class.findMany({
          where: {
            teachers: { some: { id: profile.id } },
            isArchived: false,
          },
          select: {
            id: true,
            school: { select: { id: true, organizationId: true } },
          },
        })
      : [];
  const assignmentTypeAvailable = params.id
    ? await isAssignmentTypeAvailableForAnyScope({
        assignmentTypeId: params.id,
        scopes: buildAssignmentTypeScopes({
          organizationId: profile.organization.id,
          teacherProfileId: profile.id,
          teacherClasses,
        }),
      })
    : false;
  const assignmentType = assignmentTypeAvailable
    ? await prisma.assignmentType.findFirst({
        where: {
          id: params.id,
          archivedAt: null,
        },
        select: { id: true, systemKey: true },
      })
    : null;

  if (!assignmentType) {
    return redirectWithToast('/app', {
      type: 'error',
      description: 'Assignment type not found',
    });
  }

  if (profile.role !== 'TEACHER') {
    return redirectWithToast('/app', {
      type: 'error',
      description: 'Start writing from an assignment in one of your classes.',
    });
  }

  if (assignmentType.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY) {
    throw new Response(null, { status: 404 });
  }

  let documentId = '';
  try {
    const created = await createDocumentForAssignmentType({
      membershipId: profile.id,
      assignmentTypeId: assignmentType.id,
    });
    documentId = created.documentId;
  } catch (creationError) {
    if (creationError instanceof DocumentCreationError) {
      return redirectWithToast(`/app/assignment-types/${params.id}`, {
        type: 'error',
        description: documentCreationErrorTextForClient(
          creationError,
          'Could not create a document. Please try again.',
        ),
      });
    }
    throw creationError;
  }

  const requestUrl = new URL(request.url);
  const currentPath = `${requestUrl.pathname}${requestUrl.search}`;
  const redirectParams = new URLSearchParams({
    exitTo: currentPath,
  });

  return redirectWithToast(
    `/app/documents/${documentId}?${redirectParams.toString()}`,
    {
      type: 'success',
      description: 'Document created successfully.',
    }
  );
}

/**
 * The Thesis-Driven Essay's Modules buttons, by module id: each lesson's deck
 * three ways, its lesson plan, and on Day 1 the student handouts. Null when
 * nothing is on disk, so the page keeps its usual wording.
 */
function buildThesisDecks(
  modules: Array<{ id: string; title: string }>,
  returnTo: string
): {
  dayOne: ThesisDeckLink[];
  byModuleId: Record<string, ThesisDeckLink[]>;
} | null {
  const dayOne = availableDeckLinks(DAY_ONE_DECK, returnTo);
  if (!dayOne.length) return null;
  const byModuleId: Record<string, ThesisDeckLink[]> = {};
  for (const module of modules) {
    const deck = deckForModuleTitle(module.title);
    const moduleLinks = deck ? availableDeckLinks(deck, returnTo) : [];
    if (moduleLinks.length) byModuleId[module.id] = moduleLinks;
  }
  return { dayOne, byModuleId };
}

/**
 * Whether the modules accordion earns its place on this page.
 *
 * Every assignment type carries at least one module — it is what a direct
 * document is created from — but an exit ticket's is a single row whose
 * description restates the prompt, sitting directly under directions that
 * already explain the whole thing. Hidden there rather than deleted, because
 * the module itself is still what New -> Sample document builds from.
 */
export function showModulesAccordion(
  assignmentType: { kind?: string | null },
  moduleCount: number
): boolean {
  if (moduleCount === 0) return false;
  // Class Starter is a single module; the homepage does not need a Modules section (PKG-07 A7).
  if (assignmentType.kind === 'class_starter') return false;
  return !isExitTicketAssignmentType(assignmentType);
}

export default function AppAssignmentTypesIdRoute() {
  const user = useUser();
  const lessonPlannerEnabled =
    useRouteLoaderData<RootRoute.ComponentProps['loaderData']>('root')
      ?.lessonPlannerEnabled ?? false;
  const data = useLoaderData<typeof loader>();
  const isTeacher = user.selectedMembership?.role === 'TEACHER';
  const { locked: pendingTeachingLock } = useTeachingAccess();
  const creationLocked =
    pendingTeachingLock ||
    data.teachingLocked === true ||
    data.siteLicenseBrowse === true;
  const howToTeachLockText = howToTeachLockMessage({
    siteLicense: data.siteLicenseBrowse === true,
    teachingLocked: pendingTeachingLock || data.teachingLocked === true,
  });
  const hasModules = data.assignmentType.assignmentModules.length > 0;
  const modulesVisible = showModulesAccordion(
    data.assignmentType,
    data.assignmentType.assignmentModules.length
  );
  const navigation = useNavigation();
  const isLoading = navigation.state !== 'idle';
  const docFormRef = useRef<HTMLFormElement>(null);
  const navigateToNewAssignmentPage = useNavigateToNewAssignmentPage();
  const [exitTicketCreationOpen, setExitTicketCreationOpen] = useState(false);
  const [isPromptGeneratorOpen, setIsPromptGeneratorOpen] = useState(false);
  const [customEssayType, setCustomEssayType] =
    useState<CustomEssayType | null>(null);

  useEffect(() => {
    if (!creationLocked) return;
    if (exitTicketCreationOpen) setExitTicketCreationOpen(false);
    if (isPromptGeneratorOpen) setIsPromptGeneratorOpen(false);
    if (customEssayType !== null) setCustomEssayType(null);
  }, [
    creationLocked,
    exitTicketCreationOpen,
    isPromptGeneratorOpen,
    customEssayType,
  ]);

  const [plannedExitTicket, setPlannedExitTicket] =
    useState<ExitTicketPrefill | null>(null);
  const [exitTicketInitialPrompt, setExitTicketInitialPrompt] = useState('');
  const showPromptsLibrary = data.promptLibrary != null;
  const isExitTicketType = isExitTicketAssignmentType(data.assignmentType);
  const showClassStarterPromptGenerator =
    data.teacherPromptGeneratorEnabled && showPromptsLibrary;
  const showShortFormPromptGenerator =
    data.teacherPromptGeneratorEnabled && data.shortFormPromptLibrary != null;
  // The thesis generator saves to the Thesis-Driven Essay's own prompts, so it
  // stays there even where another type borrows its library (Pre-Writing).
  const showThesisPromptGenerator =
    data.teacherPromptGeneratorEnabled &&
    data.thesisPromptLibrary != null &&
    isThesisDrivenEssayTitle(data.assignmentType.title);
  const showExitTicketPromptGenerator =
    data.teacherPromptGeneratorEnabled && isTeacher && isExitTicketType;
  const showAnyPromptGenerator =
    showClassStarterPromptGenerator ||
    showShortFormPromptGenerator ||
    showThesisPromptGenerator ||
    showExitTicketPromptGenerator;

  // The Lesson Planner sends a teacher here with a warm-up it wrote, to be
  // assigned rather than retyped. Open the sheet on it once, then drop the
  // param so a refresh (or the back button) does not reopen it.
  const [searchParams, setSearchParams] = useSearchParams();
  const incomingPrompt = searchParams.get(NEW_PROMPT_PARAM);
  // Kept in the URL after the prompt is consumed: a teacher who followed a
  // button out of a half-finished lesson needs the way back to still be there
  // once the sheet has done its job.
  const fromLesson = searchParams.get(FROM_LESSON_PARAM);
  // Which piece of that lesson this came from, so the lesson can say
  // "Created in Yawp! · Open" once it exists (Brian's run 3, item 4).
  const fromPiece = searchParams.get(FROM_PIECE_PARAM);
  const lessonFetcher = useFetcher<{ backToLesson?: boolean }>();
  // Made from a lesson, the teacher goes straight back to it (Kevin's note 6b),
  // unless the sheet has another page to show first.
  const returnAfterMade = useRef(false);
  const tellLessonCreated = useCallback(({ nextStep }: { nextStep: boolean }) => {
    // From the chat ("b:") or the stack ("m:"): one record either way (Oct 24 handoff, task 1).
    if (!fromLesson || !(fromPiece?.startsWith('m:') || fromPiece?.startsWith('b:'))) return;
    returnAfterMade.current = !nextStep;
    lessonFetcher.submit(
      {
        intent: 'mark-created',
        conversationId: fromLesson,
        piece: fromPiece,
        yawpHref: `/app/assignment-types/${data.assignmentType.id}`,
      },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromLesson, fromPiece, data.assignmentType.id]);
  const navigate = useNavigate();
  useEffect(() => {
    if (lessonFetcher.state !== 'idle' || !lessonFetcher.data?.backToLesson) return;
    if (!returnAfterMade.current || !fromLesson) return;
    returnAfterMade.current = false;
    navigate(lessonMadeHref(fromLesson, searchParams.get(BACK_PARAM)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonFetcher.state, lessonFetcher.data]);
  useEffect(() => {
    if (!incomingPrompt || creationLocked) return;
    beginAssignmentCreation({ prompt: incomingPrompt });
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(NEW_PROMPT_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  }, [incomingPrompt, setSearchParams, creationLocked]);

  // `?new=1` opens the creation sheet once: how the new-assignment page and
  // the dashboard's + hand an exit ticket to its builder (Brian, Nov 25).
  const openNewAssignment = searchParams.get(NEW_ASSIGNMENT_PARAM) === '1';
  useEffect(() => {
    if (!openNewAssignment) return;
    if (!creationLocked) {
      beginAssignmentCreation();
    }
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(NEW_ASSIGNMENT_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNewAssignment, setSearchParams, creationLocked]);

  // The AP Lang homepage sends `?libraryEntry=<id>`: open the creation sheet
  // on that packet or prompt once, then drop the param (Dec 10).
  const incomingLibraryEntry = searchParams.get(LIBRARY_ENTRY_PARAM);
  useEffect(() => {
    if (!incomingLibraryEntry) return;
    const selection = libraryEntrySelection(incomingLibraryEntry, {
      packets: data.sourcePacketLibrary?.packets,
      argumentPrompts: data.apLangArgumentLibrary?.prompts,
    });
    if (selection && !creationLocked) {
      beginAssignmentCreation(selection);
    }
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(LIBRARY_ENTRY_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingLibraryEntry, setSearchParams, creationLocked]);

  // The Teacher's Lounge sends a teacher here to reuse another teacher's
  // shared assignment. Same door as the planner's: open the sheet on the
  // prompt once, then drop the param.
  const incomingLoungeShare = searchParams.get(LOUNGE_SHARE_PARAM);
  const loungeSharePrompt = data.loungeSharePrompt;
  useEffect(() => {
    if (!incomingLoungeShare) return;
    if (loungeSharePrompt) {
      beginAssignmentCreation({ prompt: loungeSharePrompt });
    }
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(LOUNGE_SHARE_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  }, [incomingLoungeShare, loungeSharePrompt, setSearchParams]);

  const showShortFormLibrary = data.shortFormPromptLibrary != null;
  const showDailyPagesAbout =
    isTeacher && data.assignmentType.kind === 'daily_pages';
  // Daily Pages carries one module, whose blurb is freewrite-era copy telling
  // students to throw ideas around — which the about section directly above it
  // now contradicts. The module row itself stays: documents are created inside
  // it, and `hasModules` still gates New → Sample document.
  const showModules = modulesVisible && !showShortFormLibrary;
  // Teachers see the same modules as How to Teach It rows; students, and
  // everyone while the flag is off, keep the Modules dropdown.
  const showTeachIt = showHowToTeachIt({
    isTeacher,
    flagEnabled: data.howToTeachItEnabled,
    modulesVisible: showModules,
  });
  // The same door, for the other end of the lesson: the planner sends a
  // teacher here with the exit ticket its plan ended on, already answered.
  // They still read the composed prompt in the sheet before a class sees it.
  const incomingExitTicketMode = searchParams.get(EXIT_TICKET_PARAMS.mode);
  const incomingExitTicket = useMemo(
    () => (incomingExitTicketMode ? readExitTicketPrefill(searchParams) : null),
    [incomingExitTicketMode, searchParams]
  );
  useEffect(() => {
    if (!incomingExitTicketMode) return;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const key of Object.values(EXIT_TICKET_PARAMS)) next.delete(key);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
    // A hand-edited link that describes no ticket we can build opens nothing,
    // rather than a sheet answered with something nobody chose.
    if (!incomingExitTicket || creationLocked) return;
    beginAssignmentCreation({ plannedExitTicket: incomingExitTicket });
  }, [
    incomingExitTicketMode,
    incomingExitTicket,
    setSearchParams,
    creationLocked,
  ]);

  const showThesisLibrary = data.thesisPromptLibrary != null;
  // Daily Pages reads Short Response on Brian's page (Nov 15).
  const pageHeading = landingPageHeading(
    data.landingPageKey,
    data.assignmentType.title
  );
  const landingPage = data.landingPageKey
    ? landingPageFor(data.landingPageKey, {
        // The tutor toggle is back on exit tickets (Brian, Nov 24), so the
        // page keeps its "Tutor off or on?" paragraph.
        exitTicketNoTutor: false,
        // Landing copy replaced AboutExitTicket on this type, so v2 scoring
        // (points, not bands) has to be said here when the flag is on.
        exitTicketGradingV2: data.exitTicketRevisedBuilderEnabled,
      })
    : null;
  const isApHistoryAssignmentType =
    data.assignmentType.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY;
  const canCreateDirectDocument = !isApHistoryAssignmentType;
  const assignmentSheetClasses = isApHistoryAssignmentType
    ? (data.apHistoryLibrary?.teacherClasses ?? [])
    : data.teacherClasses;
  const requestedClassId = searchParams.get('classId');
  const initialApHistoryClassId = requestedClassId && assignmentSheetClasses.some(
    (klass) => klass.id === requestedClassId
  )
    ? requestedClassId
    : undefined;

  function defaultCreationClassId() {
    return initialApHistoryClassId ?? assignmentSheetClasses[0]?.id ?? '';
  }

  function startFullPageAssignmentCreation(input?: {
    prompt?: string;
    title?: string;
    apHistoryLibraryEntryId?: string;
    sourcePacketEntryId?: string;
    classId?: string;
  }) {
    if (creationLocked) return;
    navigateToNewAssignmentPage({
      assignmentTypeId: data.assignmentType.id,
      classId: input?.classId || defaultCreationClassId(),
      prompt: input?.prompt,
      title: input?.title,
      apHistoryLibraryEntryId: input?.apHistoryLibraryEntryId,
      sourcePacketEntryId: input?.sourcePacketEntryId,
    });
  }

  function startExitTicketAssignmentCreation(input?: {
    prompt?: string;
    plannedExitTicket?: ExitTicketPrefill | null;
  }) {
    if (creationLocked) return;
    setPlannedExitTicket(input?.plannedExitTicket ?? null);
    setExitTicketInitialPrompt(input?.prompt ?? '');
    setExitTicketCreationOpen(true);
  }

  function beginAssignmentCreation(input?: {
    prompt?: string;
    title?: string;
    apHistoryLibraryEntryId?: string;
    sourcePacketEntryId?: string;
    plannedExitTicket?: ExitTicketPrefill | null;
  }) {
    if (isExitTicketType) {
      startExitTicketAssignmentCreation({
        prompt: input?.prompt,
        plannedExitTicket: input?.plannedExitTicket,
      });
      return;
    }
    startFullPageAssignmentCreation({
      prompt: input?.prompt,
      title: input?.title,
      apHistoryLibraryEntryId: input?.apHistoryLibraryEntryId,
      sourcePacketEntryId: input?.sourcePacketEntryId,
    });
  }

  // AP Lang essay pages share the AP Lang booklet art until a type has its
  // own image (Brian, Dec 11).
  const headerImageSrc = data.assignmentType.image
    ? `/api/image/course/${data.assignmentType.image.id}`
    : isApLangAssignmentTypeKind(data.assignmentType.kind)
      ? AP_LANG_TILE_IMAGE_SRC
      : null;

  const exitTicketCreationType = {
    id: data.assignmentType.id,
    title: data.assignmentType.title,
    kind: data.assignmentType.kind,
    rubricName: data.assignmentType.rubric?.name ?? null,
    collaborationSupported: data.assignmentType.collaborationSupported,
    gradesGrammar: data.assignmentTypeGradesGrammar,
    ...data.assignmentCreationAvailability,
  };

  return (
    <div
      className="no-scrollbar h-full w-full overflow-y-scroll"
      data-tour-variant={
        assignmentTypeTourVariant(data.assignmentType) ?? undefined
      }
    >
      <div className="mx-auto flex h-full w-full max-w-screen-md flex-col p-3 sm:p-5">
        <div className="mb-4 flex justify-between gap-2">
          {/* Arriving from a lesson, the way back is to that lesson. The
              planner embeds this page's creator inside a plan, so a teacher
              gets here mid-lesson and "Back to dashboard" strands them. */}
          <Button asChild variant="outline">
            {fromLesson && lessonPlannerEnabled ? (
              <Link
                to={lessonBackHref(fromLesson, searchParams.get(BACK_PARAM))}
                className="w-fit"
                data-testid="back-to-lesson"
              >
                <CaretLeftIcon className="mr-1 h-5 w-5" /> Back to your lesson
              </Link>
            ) : data.backToApLang ? (
              <Link to="/app/ap-lang" className="w-fit" data-testid="back-to-ap-lang">
                <CaretLeftIcon className="mr-1 h-5 w-5" /> Back to AP Lang
              </Link>
            ) : (
              <Link to="/app" className="w-fit">
                <CaretLeftIcon className="mr-1 h-5 w-5" /> Back to dashboard
              </Link>
            )}
          </Button>

          {isTeacher ? (
            <div className="flex items-center gap-2">
              {assignmentTypeHasHowItWorksGuide(
                {
                  title: data.assignmentType.title,
                  kind: data.assignmentType.kind,
                },
                // The Exit Ticket guide comes with Brian's landing page.
                { exitTicketGuide: data.landingPageKey === 'exit-ticket' }
              ) ? (
                <SeeHowItWorksLink
                  to={`/app/assignment-types/${data.assignmentType.id}/how-it-works`}
                />
              ) : null}
              {canCreateDirectDocument ? (
                <>
                  <Form method="post" ref={docFormRef} className="hidden" />
                  {creationLocked ? (
                    wrapPreviewAssignmentCreationControl(
                      true,
                      <Button
                        type="button"
                        className="w-fit"
                        data-tour="type-new"
                      >
                        New <ChevronDownIcon className="ml-1 h-4 w-4" />
                      </Button>,
                      data.siteLicenseBrowse
                        ? 'Comes with a school site license.'
                        : undefined
                    )
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          className="w-fit"
                          data-tour="type-new"
                        >
                          New <ChevronDownIcon className="ml-1 h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          disabled={data.teacherClasses.length === 0}
                          onSelect={() => beginAssignmentCreation()}
                        >
                          Assignment
                        </DropdownMenuItem>
                        {showAnyPromptGenerator ? (
                          <DropdownMenuItem
                            onSelect={() => setIsPromptGeneratorOpen(true)}
                          >
                            Generate a prompt
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem
                          disabled={!hasModules || isLoading}
                          onSelect={() => docFormRef.current?.requestSubmit()}
                        >
                          Sample document
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </>
              ) : null}
              {isApHistoryAssignmentType ? (
                creationLocked ? (
                  wrapPreviewAssignmentCreationControl(
                    true,
                    <Button type="button" className="w-fit">
                      Create assignment{' '}
                      <ChevronDownIcon className="ml-1 h-4 w-4" />
                    </Button>,
                    data.siteLicenseBrowse
                      ? 'Comes with a school site license.'
                      : undefined
                  )
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        className="w-fit"
                        disabled={assignmentSheetClasses.length === 0}
                      >
                        Create assignment{' '}
                        <ChevronDownIcon className="ml-1 h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => setCustomEssayType('dbq')}
                      >
                        New DBQ (document-based)
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setCustomEssayType('leq')}
                      >
                        New LEQ (long essay)
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              ) : null}
              {isExitTicketType ? (
                <AssignmentCreationSheet
                  open={exitTicketCreationOpen}
                  onOpenChange={(open) => {
                    setExitTicketCreationOpen(open);
                    if (!open) {
                      setPlannedExitTicket(null);
                      setExitTicketInitialPrompt('');
                    }
                  }}
                  onCreated={tellLessonCreated}
                  entryPoint="assignment-type"
                  exitTicketBuilderV3Enabled={data.exitTicketBuilderV3Enabled}
                  exitTicketRevisedBuilderEnabled={
                    data.exitTicketRevisedBuilderEnabled
                  }
                  fixedAssignmentTypeId={data.assignmentType.id}
                  assignmentTypes={[exitTicketCreationType]}
                  teacherClasses={assignmentSheetClasses}
                  fixedClassId={initialApHistoryClassId}
                  initialPrompt={exitTicketInitialPrompt}
                  titleRequired
                  teachingLocked={creationLocked}
                  {...exitTicketSheetPropsFromPrefill(plannedExitTicket)}
                />
              ) : null}
              {showThesisPromptGenerator ? (
                <ThesisPromptGenerator
                  open={isPromptGeneratorOpen}
                  onOpenChange={setIsPromptGeneratorOpen}
                  assignmentTypeId={data.assignmentType.id}
                  onUsePrompt={(promptBody) => {
                    if (creationLocked) return;
                    setIsPromptGeneratorOpen(false);
                    beginAssignmentCreation({ prompt: promptBody });
                  }}
                />
              ) : showShortFormPromptGenerator ? (
                <ShortFormPromptGenerator
                  open={isPromptGeneratorOpen}
                  onOpenChange={setIsPromptGeneratorOpen}
                  assignmentTypeId={data.assignmentType.id}
                  onUsePrompt={(prompt) => {
                    if (creationLocked) return;
                    setIsPromptGeneratorOpen(false);
                    beginAssignmentCreation({ prompt });
                  }}
                />
              ) : showClassStarterPromptGenerator ? (
                <DailyPagesPromptGenerator
                  open={isPromptGeneratorOpen}
                  onOpenChange={setIsPromptGeneratorOpen}
                  assignmentTypeId={data.assignmentType.id}
                  onUsePrompt={(prompt) => {
                    if (creationLocked) return;
                    setIsPromptGeneratorOpen(false);
                    beginAssignmentCreation({ prompt });
                  }}
                />
              ) : showExitTicketPromptGenerator ? (
                <ExitTicketPromptGenerator
                  open={isPromptGeneratorOpen}
                  onOpenChange={setIsPromptGeneratorOpen}
                  onUsePrompt={(option: GeneratedExitTicketOption) => {
                    if (creationLocked) return;
                    setIsPromptGeneratorOpen(false);
                    beginAssignmentCreation({
                      plannedExitTicket: {
                        mode: 'specific',
                        focus: option.focusHint ?? 'understand-text',
                        topic: option.prompt,
                        answerType: null,
                        lessonNotes: null,
                        reflectionPrompt: null,
                        graded: false,
                        pointValue: null,
                        grading: null,
                      },
                    });
                  }}
                />
              ) : null}
              {isApHistoryAssignmentType ? (
                <CreateCustomApHistorySheet
                  assignmentTypeId={data.assignmentType.id}
                  teacherClasses={assignmentSheetClasses}
                  open={customEssayType !== null}
                  onOpenChange={(o) => {
                    if (!o) setCustomEssayType(null);
                  }}
                  essayType={customEssayType ?? 'dbq'}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col items-start gap-6 pb-6 sm:flex-row">
          {headerImageSrc ? (
            <img
              src={headerImageSrc}
              alt={pageHeading}
              className="h-auto w-screen min-w-[170px] max-w-[250px] rounded-lg object-cover"
            />
          ) : null}
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-bold">{pageHeading}</h1>
            {data.siteLicenseBrowse ? (
              <p
                data-testid="site-license-browse-note"
                className="rounded-lg border bg-muted px-4 py-3 text-sm text-foreground"
              >
                Comes with a school site license.
              </p>
            ) : null}
            {landingPage ? (
              <LandingDescription page={landingPage} />
            ) : (
              <p className="text-sm sm:text-base">
                {data.assignmentType.description}
              </p>
            )}
          </div>
        </div>
        {landingPage ? (
          <HowToTeachLockMessageProvider message={howToTeachLockText}>
            <LandingSections
              page={landingPage}
              modules={data.assignmentType.assignmentModules}
              lessonVideos={data.landingVideos}
              lessonPlannerHref={
                lessonPlannerEnabled ? '/app/lesson-planner' : undefined
              }
              howToTeachAssetsLocked={data.howToTeachAssetsLocked}
            />
          </HowToTeachLockMessageProvider>
        ) : null}
        {/* Brian's landing page replaces every block from here to the
            library: the old directions and the Modules accordion. */}
        {!landingPage && data.showAboutExitTicket ? (
          <AboutExitTicket
            gradingV2={data.exitTicketRevisedBuilderEnabled}
          />
        ) : null}
        {!landingPage && data.promptLibrary ? (
          <div data-tour="type-directions">
            <TeacherDirections variant={data.promptLibrary.variant} />
          </div>
        ) : null}
        {!landingPage && showDailyPagesAbout ? <AboutDailyPages /> : null}
        {!landingPage && showThesisLibrary ? (
          <div data-tour="type-directions">
            <ThesisTeacherDirections />
          </div>
        ) : null}
        {!landingPage && data.apHistoryLibrary?.mode === 'teacher' ? (
          <ApHistoryTeacherDirections />
        ) : null}
        {!landingPage && showTeachIt ? (
          <HowToTeachLockMessageProvider message={howToTeachLockText}>
            <HowToTeachIt
              modules={data.assignmentType.assignmentModules}
              assetsLocked={data.howToTeachAssetsLocked}
            />
          </HowToTeachLockMessageProvider>
        ) : !landingPage && showModules ? (
          <Accordion type="single" collapsible data-tour="type-modules">
            <AccordionItem value="modules">
              <AccordionTrigger className="py-2 text-base">
                Modules
              </AccordionTrigger>
              <AccordionContent>
                {data.thesisDecks ? (
                  <p className="mb-3 text-sm text-muted-foreground">
                    Click on the modules to see the overview of the writing
                    process that you&rsquo;ll teach your students. Each module
                    has its slide deck, to present here or to edit in Google
                    Slides or PowerPoint, and its lesson plan. Training videos
                    are in the Teachers&rsquo; Lounge.
                  </p>
                ) : showThesisLibrary ? (
                  <p className="mb-3 text-sm text-muted-foreground">
                    Click on the modules to see the overview of the writing
                    process that you&rsquo;ll teach your students. Training
                    videos and lesson materials are available in the
                    Teachers&rsquo; Lounge.
                  </p>
                ) : null}
                {data.thesisDecks?.dayOne.length ? (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <span>Before the first module: introduce Yawp! on Day 1.</span>
                    <ThesisDeckLinks links={data.thesisDecks.dayOne} />
                  </div>
                ) : null}
                <Accordion type="multiple">
                  {data.assignmentType.assignmentModules.map((cm) => (
                    <AccordionItem
                      key={cm.id}
                      value={cm.id}
                      className="border-b border-border/40"
                    >
                      <AccordionTrigger className="py-2 text-sm">
                        {cm.title}
                      </AccordionTrigger>
                      <AccordionContent className="text-muted-foreground">
                        {cm.description || 'No description.'}
                        {data.thesisDecks?.byModuleId[cm.id] ? (
                          <div className="mt-3">
                            <ThesisDeckLinks
                              links={data.thesisDecks.byModuleId[cm.id]}
                            />
                          </div>
                        ) : null}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        ) : null}
        {data.promptLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <PromptsLibrary
              topNote={landingPage?.libraryNote ?? null}
              prompts={data.promptLibrary.prompts}
              facets={data.promptLibrary.facets}
              optionCounts={data.promptLibrary.optionCounts}
              totalCount={data.promptLibrary.totalCount}
              assignmentCreationLocked={creationLocked}
              onSelectPrompt={(prompt) => {
                if (creationLocked) return;
                beginAssignmentCreation({ prompt });
              }}
            />
          </div>
        ) : null}
        {data.shortFormPromptLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <ShortFormPromptsLibrary
              prompts={data.shortFormPromptLibrary.prompts}
              facets={data.shortFormPromptLibrary.facets}
              optionCounts={data.shortFormPromptLibrary.optionCounts}
              totalCount={data.shortFormPromptLibrary.totalCount}
              assignmentCreationLocked={creationLocked}
              onSelectPrompt={(prompt) => {
                if (creationLocked) return;
                beginAssignmentCreation({ prompt });
              }}
            />
          </div>
        ) : null}
        {data.thesisPromptLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <ThesisPromptsLibrary
              topNote={landingPage?.libraryNote ?? null}
              prompts={data.thesisPromptLibrary.prompts}
              facets={data.thesisPromptLibrary.facets}
              optionCounts={data.thesisPromptLibrary.optionCounts}
              totalCount={data.thesisPromptLibrary.totalCount}
              assignmentCreationLocked={creationLocked}
              onSelectPrompt={(prompt) => {
                if (creationLocked) return;
                beginAssignmentCreation({ prompt });
              }}
            />
          </div>
        ) : null}
        {data.actPromptLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <ActPromptsLibrary
              topNote={landingPage?.libraryNote ?? null}
              prompts={data.actPromptLibrary.prompts}
              assignmentCreationLocked={creationLocked}
              onSelectPrompt={({ title, prompt }) => {
                if (creationLocked) return;
                beginAssignmentCreation({ title, prompt });
              }}
            />
          </div>
        ) : null}
        {data.apLangArgumentLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <ApLangArgumentLibrary
              topNote={landingPage?.libraryNote ?? null}
              prompts={data.apLangArgumentLibrary.prompts}
              assignmentCreationLocked={creationLocked}
              onSelectPrompt={({ title, prompt }) => {
                if (creationLocked) return;
                beginAssignmentCreation({ title, prompt });
              }}
            />
          </div>
        ) : null}
        {data.sourcePacketLibrary ? (
          <div className="pb-6" data-tour="type-library">
            <SourcePacketLibrary
              topNote={landingPage?.libraryNote ?? null}
              packets={data.sourcePacketLibrary.packets}
              assignmentCreationLocked={creationLocked}
              onSelectPacket={(packet) => {
                if (creationLocked) return;
                beginAssignmentCreation({
                  title: packet.title,
                  prompt: sourcePacketAssignmentPrompt(packet),
                  sourcePacketEntryId: packet.libraryEntryId,
                });
              }}
            />
          </div>
        ) : null}
        {data.apHistoryLibrary ? (
          <>
            <ApHistoryGradingBreakdown
              audience="teacher"
            />
            <div className="pb-6">
              <ApPromptsLibrary
                entries={data.apHistoryLibrary.entries}
                assignmentCreationLocked={creationLocked}
                onSelectEntry={(entry) => {
                  if (creationLocked) return;
                  beginAssignmentCreation({
                    apHistoryLibraryEntryId: entry.externalKey,
                    title: entry.title,
                    prompt: entry.prompt,
                  });
                }}
              />
            </div>
          </>
        ) : null}
        <div data-tour="type-documents">
          {data.documents.length ? (
            <>
              <div className="grid grid-cols-2 gap-3 pb-10 pt-6 sm:grid-cols-2 md:grid-cols-3">
                {data.documents.map((doc) => (
                  <DocumentLink
                    key={doc.id}
                    doc={doc}
                    exitTo={`/app/assignment-types/${data.assignmentType.id}`}
                    isStudentView
                  />
                ))}
              </div>
              {data.archivedDocuments.length > 0 && (
                <div className="pb-10">
                  <Accordion type="single" collapsible>
                    <AccordionItem value="archived" className="border-none">
                      <AccordionTrigger className="text-sm text-muted-foreground hover:no-underline py-2">
                        View archived documents ({data.archivedDocuments.length})
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-2 md:grid-cols-3">
                          {data.archivedDocuments.map((doc) => (
                            <DocumentLink
                              key={doc.id}
                              doc={doc}
                              exitTo={`/app/assignment-types/${data.assignmentType.id}`}
                              isArchived
                              isStudentView
                            />
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              )}
            </>
          ) : !hasModules ? (
            <NoDataPlaceholder
              title="No modules"
              subtitle="Come back later to check for modules to work through."
            />
          ) : (
            <NoDataPlaceholder
              title="No documents"
              subtitle={
                isTeacher && canCreateDirectDocument ? (
                  <>
                    Hit the <code className="px-1">New +</code> button above to
                    create your first document.
                  </>
                ) : isTeacher ? (
                  'Choose a prompt from the AP History library to create an assignment.'
                ) : (
                  'Open an assignment from one of your classes to start writing.'
                )
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
