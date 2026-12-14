import { FreeTierAnnouncements } from '~/components/free-tier/free-tier-announcements';
import {
  useFreeAccountUsage,
  FreeAssignmentTiles,
  FreeAccountChecklist,
} from '~/components/free-account-usage';
import {
  freeTierShowAdvocatePack,
  freeTierShowGettingStartedChecklist,
} from '~/domain/free-tier/getting-started-grade';
import { LockedDashboardGettingStarted } from '~/components/free-tier/locked-dashboard-getting-started';
import { LockedDashboardPendingCard } from '~/components/free-tier/locked-dashboard-pending-card';
import { useTeachingAccess } from '~/components/free-tier/teaching-access-context';
import { freeTierStandardPageShellClassName } from '~/components/free-tier/free-tier-teacher-page-chrome';
import { TeachingAccessDashboardSkeleton } from '~/components/free-tier/teaching-access-dashboard-skeleton';
import { type LoaderFunctionArgs, data as dataResponse } from 'react-router';
import {
  Form,
  Link,
  useFetcher,
  useLoaderData,
  useRevalidator,
  useRouteLoaderData,
  useNavigate,
  useSearchParams,
} from 'react-router';
import { PenLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Route as RootRoute } from '../../+types/root';
import { Button } from '~/components/ui/button';
import { NoDataPlaceholder } from '~/components/no-data-placeholder.js';
import { useUser } from '~/hooks/useUser.js';
import { requireMembership, requireUserId } from '~/utils/auth.server.js';
import { prisma } from '~/utils/db.server.js';
import { loadTeacherClassArtKeys } from '~/utils/class-art-assignment.server';
import {
  filterAssignmentTypesForOrganizationPlan,
  loadAssignmentCreationQuotasForTypes,
} from '~/utils/assignment-quota.server';
import { getAvailableAssignmentTypesForScopes } from '~/utils/assignment-type-access.server';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';
import { groupApLangDashboardTiles } from '~/domain/ap-lang/dashboard-tile';
import { isApLangAssignmentTypeKind } from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { AP_LANG_PRACTICE_FLAG } from '~/domain/feature-flags/feature-flags';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import type { TeacherClassCardData } from '~/components/teacher-class-card';
import { StudentClassCard } from '~/components/student-class-card';
import { getTeacherClassCardStatsByClassIds } from '~/utils/teacher-class-card-stats.server';
import { getTeacherRecentActiveClassIds } from '~/utils/teacher-dashboard-recent-classes.server';
import { getStudentEnrolledClasses } from '~/utils/student-classes.server';
import { loadRecentlyGradedForStudent } from '~/utils/student-recently-graded.server';
import { StudentRecentlyGraded } from '~/components/student-recently-graded';
import {
  resolveSchoolYearScopeForMembership,
  schoolYearWhere,
} from '~/utils/school-year-scope.server';
import { ClassesAtAGlance } from './components/classes-at-a-glance';
import { TeacherDashboardColumns } from './components/teacher-dashboard-columns';
import { LessonSetCelebration } from '~/routes/app.lesson-planner_.$conversationId.packet/v3/lesson-set-celebration';
import { playYawpUnlessPlaying } from '~/domain/lesson-planner/celebration';
import { useYawpOnAssignmentCreate } from '~/components/free-tier/assignment-created-yawp';
import { TeacherGradingAtAGlance } from './components/teacher-grading-at-a-glance';
import { formatClassLabel } from '~/utils/class-display';
import { useNavigateToNewAssignmentPage } from '~/domain/free-tier/navigate-to-new-assignment-page';
import { cn } from '~/utils/misc';
import { writingPracticeAssignmentTitle } from '~/utils/writing-lessons/assignment-title';
import {
  computeAssignedProgress,
  getAssignedPracticeForStudent,
} from '~/utils/writing-lessons/practice-assignments.server';
import { getQuickWritingLessonBySlug } from '~/utils/writing-lessons/static-lessons.server';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import {
  FirstAssignmentCelebrationReopenButton,
  FirstAssignmentCelebrationScrim,
  type FirstAssignmentCelebrationPreview,
  syncFirstAssignmentCelebrationPending,
} from '~/components/free-tier/first-assignment-congratulations-dialog';
import {
  acknowledgeFirstAssignmentCelebration,
  readFirstAssignmentCelebrationPending,
  readFirstAssignmentCelebrationPendingClassId,
  writeFirstAssignmentCelebrationPending,
  isFirstAssignmentCelebrationAcknowledged,
} from '~/domain/free-tier/first-assignment-celebration.client';
import { getGrammarGradingAssignmentTypeIds } from '~/domain/assignment-types/assignment-type-grading-config.server';
import { loadSiteLicenseLockedAssignmentTiles } from '~/domain/free-tier/site-license-locked-assignment-tiles.server';
import { shouldHideFreeTierTeachingSecrets } from '~/domain/free-tier/locked-preview.server';
const DASHBOARD_MAX_TEACHER_CLASSES = 6;

function formatAssignmentDueDate(iso: string): string {
  // Render date-only consistently regardless of local timezone
  // by formatting in UTC (matches assignment due-date displays elsewhere).
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

export type AssignmentTypeRow = {
  id: string;
  title: string;
  kind?: string | null;
  systemKey?: string | null;
  collaborationSupported?: boolean;
  image?: { id: string; altText?: string | null } | null;
  rubric?: { name: string } | null;
};

export async function loader({ request }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  const useStudentExperience = profile.role === 'STUDENT';
  if (!useStudentExperience) {
    // Demo/dev only (the module checks): Brian Teacher's demo class fills
    // itself in the background, the opening set or work a restart
    // interrupted. Never awaited, so the dashboard never waits on it.
    void import('~/dev-panel/demo-class/demo-class.server')
      .then(({ ensureDemoClass }) => ensureDemoClass({ userId }))
      .catch(() => {});
  }
  // The dashboard is the first thing either role sees, so it has to obey the
  // same school year everything else does.
  const schoolYearScope = await resolveSchoolYearScopeForMembership(
    request,
    profile
  );

  const studentClassCount = useStudentExperience
    ? ((
        await prisma.orgMembership.findUnique({
          where: { id: profile.id },
          select: { _count: { select: { classesAsStudent: true } } },
        })
      )?._count.classesAsStudent ?? 0)
    : 0;

  const isStudentOnlyWithNoClasses =
    useStudentExperience && !profile.isOrgOwner && studentClassCount === 0;

  // Student assignment types were only used for the retired "Write something new"
  // entry point. Students now start writing only from a class assignment.
  let studentAssignmentClassIds: string[] = [];
  if (useStudentExperience) {
    const studentClasses = await prisma.class.findMany({
      where: {
        students: { some: { id: profile.id } },
        ...schoolYearWhere(schoolYearScope),
      },
      select: { id: true },
    });
    studentAssignmentClassIds = studentClasses.map((klass) => klass.id);
  }

  const teacherAssignmentClassScopes = !useStudentExperience
    ? await prisma.class
        .findMany({
          where: {
            teachers: { some: { id: profile.id } },
            isArchived: false,
          },
          select: {
            id: true,
            school: { select: { id: true, organizationId: true } },
          },
        })
        .then((classes) =>
          classes.map((klass) => ({
            id: klass.id,
            organizationId: klass.school.organizationId,
            schoolId: klass.school.id,
            teacherProfileId: profile.id,
          }))
        )
    : [];
  const assignmentsEnabled = useStudentExperience
    ? studentAssignmentClassIds.length > 0
    : teacherAssignmentClassScopes.length > 0;

  const enrolledClasses = useStudentExperience
    ? await getStudentEnrolledClasses(profile.id, schoolYearScope)
    : [];

  // Released grades only, each linking straight to the graded submission, so a
  // student sees "it's graded" the moment they land (Brian, Nov 30).
  const recentlyGraded = useStudentExperience
    ? await loadRecentlyGradedForStudent(profile.id)
    : [];

  const hideTeachingSecrets = !useStudentExperience
    ? await shouldHideFreeTierTeachingSecrets(userId)
    : false;

  const teacherClasses = !useStudentExperience
    ? await prisma.class.findMany({
        where: {
          teachers: { some: { id: profile.id } },
          isArchived: false,
          ...schoolYearWhere(schoolYearScope),
        },
        select: {
          id: true,
          grade: true,
          period: true,
          title: true,
          schoolYear: true,
          classArtIndex: true,
          ...(hideTeachingSecrets ? {} : { code: true }),
          classArtKey: true,
          school: { select: { id: true, name: true, organizationId: true } },
          _count: {
            select: { students: true, teachers: true, classAssignments: true },
          },
        },
      })
    : [];

  // Sort teacher classes with recent activity first.
  let teacherClassesOrdered: typeof teacherClasses = teacherClasses;
  let recentActiveClassIds: string[] = [];
  if (!useStudentExperience && teacherClasses.length > 0) {
    recentActiveClassIds = await getTeacherRecentActiveClassIds({
      teacherClassIds: teacherClasses.map((klass) => klass.id),
      classes: teacherClasses.map((klass) => ({
        id: klass.id,
        schoolYear: klass.schoolYear,
      })),
    });
    const recentClassIdRank = new Map(
      recentActiveClassIds.map((classId, index) => [classId, index])
    );
    teacherClassesOrdered = [...teacherClasses].sort((a, b) => {
      const aRank = recentClassIdRank.get(a.id);
      const bRank = recentClassIdRank.get(b.id);

      if (aRank !== undefined && bRank !== undefined) {
        return aRank - bRank;
      }
      if (aRank !== undefined) {
        return -1;
      }
      if (bRank !== undefined) {
        return 1;
      }

      return (
        (a.title ?? '').localeCompare(b.title ?? '') ||
        (a.grade ?? '').localeCompare(b.grade ?? '') ||
        (a.period ?? '').localeCompare(b.period ?? '')
      );
    });
  }

  const teacherClassStatsById = !useStudentExperience
    ? await getTeacherClassCardStatsByClassIds(
        teacherClasses.map((klass) => klass.id)
      )
    : new Map<
        string,
        {
          ungradedCount: number;
          gradedUnreleasedCount: number;
          documentCount: number;
        }
      >();

  // Distinct art across the teacher's classes, same as My Classes.
  const teacherClassArtKeys = !useStudentExperience
    ? await loadTeacherClassArtKeys(profile.id)
    : new Map<string, string>();

  const teacherClassCards: TeacherClassCardData[] = !useStudentExperience
    ? teacherClassesOrdered
        .map((klass) => {
          return {
            id: klass.id,
            code: hideTeachingSecrets ? null : klass.code,
            grade: klass.grade,
            period: klass.period,
            title: klass.title,
            classArtKey:
              teacherClassArtKeys.get(klass.id) ?? klass.classArtKey,
            legacyClassArtIndex: klass.classArtIndex,
            school: { id: klass.school.id, name: klass.school.name },
            _count: {
              students: klass._count.students,
              assignments: klass._count.classAssignments,
            },
            stats: teacherClassStatsById.get(klass.id),
          };
        })
        .slice(0, DASHBOARD_MAX_TEACHER_CLASSES)
    : [];

  const teacherWorkspaceClassStats = !useStudentExperience
    ? teacherClasses.map((klass) => {
        const classStats = teacherClassStatsById.get(klass.id);
        return {
          assignments: klass._count.classAssignments,
          ungradedCount: classStats?.ungradedCount ?? 0,
          gradedUnreleasedCount: classStats?.gradedUnreleasedCount ?? 0,
        };
      })
    : [];

  const teacherAssignmentTypes =
    !useStudentExperience &&
    assignmentsEnabled &&
    teacherAssignmentClassScopes.length > 0
      ? await getAvailableAssignmentTypesForScopes<AssignmentTypeRow>({
          scopes: teacherAssignmentClassScopes,
          select: {
            id: true,
            title: true,
            kind: true,
            collaborationSupported: true,
            systemKey: true,
            image: { select: { id: true, altText: true } },
            rubric: { select: { name: true } },
          },
          orderBy: { position: 'asc' },
        })
      : [];

  const enabledTeacherClasses =
    !useStudentExperience && assignmentsEnabled ? teacherClassesOrdered : [];
  const assignmentCreationClasses = enabledTeacherClasses;
  const creationTypeRows =
    filterAssignmentTypesForOrganizationPlan<AssignmentTypeRow>(
      profile.organization,
      teacherAssignmentTypes.filter(
        (type) => type.systemKey !== AP_HISTORY_ASSIGNMENT_TYPE_KEY
      )
    );
  const teacherAssignmentTypesForGlance =
    filterAssignmentTypesForOrganizationPlan<AssignmentTypeRow>(
      profile.organization,
      teacherAssignmentTypes
    );
  // One query for the whole list, so the creation sheet knows which types can
  // offer the teacher's grammar-grading toggle.
  const gradesGrammarIds = await getGrammarGradingAssignmentTypeIds(
    creationTypeRows.map((type) => type.id)
  );
  const quotaByTypeId = await loadAssignmentCreationQuotasForTypes(
    profile.organization,
    creationTypeRows.map((type) => ({ id: type.id, kind: type.kind ?? null }))
  );
  const assignmentCreationTypes = creationTypeRows.map((type) => ({
    id: type.id,
    title: type.title,
    // AssignmentTypeRow is shared with student-side selects that do not ask
    // for this column, so it is optional there and defaulted here.
    collaborationSupported: type.collaborationSupported ?? false,
    kind: type.kind ?? null,
    imageId: type.image?.id ?? null,
    imageTitle: type.image?.altText ?? null,
    rubricName: type.rubric?.name ?? null,
    gradesGrammar: gradesGrammarIds.has(type.id),
    ...quotaByTypeId.get(type.id),
  }));
  // One AP Lang tile opening the AP Lang homepage, in place of three (Dec 10).
  // The flag is read only when the teacher has an AP Lang type at all.
  const assignmentTileTypes = groupApLangDashboardTiles(
    assignmentCreationTypes,
    assignmentCreationTypes.some((type) => isApLangAssignmentTypeKind(type.kind)) &&
      (await isFeatureFlagEnabled(AP_LANG_PRACTICE_FLAG, profile.organization.id))
  );
  // Pending teachers see the site-license tiles grayed out too (Brian, Nov 28).
  const siteLicenseLockedAssignmentTiles =
    await loadSiteLicenseLockedAssignmentTiles(profile.organization);

  // A student's assigned Writing Fundamentals practice, surfaced on their
  // dashboard alongside their classes (each card links into the practice
  // runner). Grammar sets report answered progress; composition sets report
  // mastery.
  const writingPracticeAssignments = useStudentExperience
    ? (await getAssignedPracticeForStudent(profile.id)).map(
        (classAssignment) => {
          const { assignment } = classAssignment;
          const progress = computeAssignedProgress(
            classAssignment.attempts.map((attempt) => ({
              promptId: attempt.promptId,
              lessonSlug: attempt.lessonSlug,
              status: attempt.status,
            }))
          );
          const hasComposition = assignment.lessonSlugs.some(
            (slug) =>
              getQuickWritingLessonBySlug(slug)?.section === 'Composition'
          );
          return {
            id: classAssignment.id,
            title: writingPracticeAssignmentTitle(assignment),
            problemCount: assignment.problemCount,
            dueAt: assignment.dueAt ? assignment.dueAt.toISOString() : null,
            hasComposition,
            doneCount: Math.min(progress.doneCount, assignment.problemCount),
            masteredCount: Math.min(
              progress.masteredCount,
              assignment.problemCount
            ),
            classLabel: {
              grade: classAssignment.class.grade,
              period: classAssignment.class.period,
              title: classAssignment.class.title,
            },
          };
        }
      )
    : [];

  const teacherClassesForClient = hideTeachingSecrets
    ? teacherClassesOrdered.map(({ code: _code, ...klass }) => klass)
    : teacherClassesOrdered;

  const celebrationAssignmentId = new URL(request.url).searchParams.get(
    'firstAssignment'
  );
  const celebrationClassIdParam = new URL(request.url).searchParams.get(
    'firstAssignmentClassId'
  );
  let firstAssignmentCelebrationPreview: FirstAssignmentCelebrationPreview | null =
    null;
  if (!useStudentExperience && celebrationAssignmentId) {
    const classAssignment = await prisma.classAssignment.findFirst({
      where: {
        assignmentId: celebrationAssignmentId,
        ...(celebrationClassIdParam
          ? { classId: celebrationClassIdParam }
          : {}),
        class: { teachers: { some: { id: profile.id } } },
      },
      select: {
        dueAt: true,
        assignment: {
          select: { id: true, title: true, assignmentTypeId: true },
        },
        class: {
          select: { id: true, title: true, grade: true, period: true },
        },
      },
    });
    if (classAssignment) {
      firstAssignmentCelebrationPreview = {
        assignmentId: classAssignment.assignment.id,
        classId: classAssignment.class.id,
        title: classAssignment.assignment.title?.trim() || 'Untitled assignment',
        assignmentTypeId: classAssignment.assignment.assignmentTypeId,
        dueAt: classAssignment.dueAt?.toISOString() ?? null,
        classDisplayName: formatClassLabel(classAssignment.class),
      };
    }
  }

  return dataResponse({
    requiresClassCode: isStudentOnlyWithNoClasses,
    enrolledClasses,
    recentlyGraded,
    writingPracticeAssignments,
    teacherClasses: teacherClassesForClient,
    assignmentsEnabled,
    teacherClassCards,
    totalTeacherClassCount: teacherClasses.length,
    teacherWorkspaceClassStats,
    teacherAssignmentTypes: teacherAssignmentTypesForGlance,
    assignmentCreationClasses: assignmentCreationClasses.map((klass) => ({
      id: klass.id,
      name: formatClassLabel(klass),
    })),
    assignmentCreationTypes,
    assignmentTileTypes,
    siteLicenseLockedAssignmentTiles,
    firstAssignmentCelebrationPreview,
  });
}

function FirstAssignmentYawpCelebration() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    playYawpUnlessPlaying();
  }, []);
  if (!show) return null;
  return <LessonSetCelebration onDone={() => setShow(false)} />;
}

function teacherFirstName(fullName: string) {
  const part = fullName.trim().split(/\s+/)[0];
  return part || fullName;
}

export default function AppRoute() {
  const data = useLoaderData<typeof loader>();
  const freeUsage = useFreeAccountUsage();
  const yawpOnAssignmentCreate = useYawpOnAssignmentCreate();
  const { locked, loading } = useTeachingAccess();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useUser();
  const rootData =
    useRouteLoaderData<RootRoute.ComponentProps['loaderData']>('root');
  const createAssignmentTriggerRef = useRef<HTMLButtonElement>(null);
  const navigateToNewAssignmentPage = useNavigateToNewAssignmentPage();
  const [firstAssignmentCelebrationOpen, setFirstAssignmentCelebrationOpen] =
    useState(false);
  const [firstAssignmentCelebrationId, setFirstAssignmentCelebrationId] =
    useState<string | null>(null);
  const [firstAssignmentCelebrationClassId, setFirstAssignmentCelebrationClassId] =
    useState<string | null>(null);
  const [firstAssignmentCelebrationSyncKey, setFirstAssignmentCelebrationSyncKey] =
    useState(0);
  const [celebrationPreview, setCelebrationPreview] =
    useState<FirstAssignmentCelebrationPreview | null>(
      () => data.firstAssignmentCelebrationPreview ?? null
    );
  const celebrationPreviewFetcher = useFetcher<typeof loader>();
  const isTeacher = user.selectedMembership?.role === 'TEACHER';
  const assignmentsEnabled = data.assignmentsEnabled ?? false;

  const dismissFirstAssignmentCelebration = () => {
    if (!firstAssignmentCelebrationId) return;
    acknowledgeFirstAssignmentCelebration(firstAssignmentCelebrationId);
    setFirstAssignmentCelebrationOpen(false);
    setFirstAssignmentCelebrationSyncKey((key) => key + 1);
  };

  const resolvedCelebrationPreview =
    celebrationPreview &&
    firstAssignmentCelebrationId &&
    celebrationPreview.assignmentId === firstAssignmentCelebrationId
      ? celebrationPreview
      : null;

  useEffect(() => {
    if (data.firstAssignmentCelebrationPreview) {
      setCelebrationPreview(data.firstAssignmentCelebrationPreview);
    }
  }, [data.firstAssignmentCelebrationPreview]);

  useEffect(() => {
    if (!isTeacher || !firstAssignmentCelebrationId || celebrationPreview) {
      return;
    }
    const params = new URLSearchParams({
      firstAssignment: firstAssignmentCelebrationId,
    });
    if (firstAssignmentCelebrationClassId) {
      params.set('firstAssignmentClassId', firstAssignmentCelebrationClassId);
    }
    celebrationPreviewFetcher.load(`/app?${params.toString()}`);
  }, [
    celebrationPreview,
    celebrationPreviewFetcher,
    firstAssignmentCelebrationClassId,
    firstAssignmentCelebrationId,
    isTeacher,
  ]);

  useEffect(() => {
    if (celebrationPreviewFetcher.data?.firstAssignmentCelebrationPreview) {
      setCelebrationPreview(
        celebrationPreviewFetcher.data.firstAssignmentCelebrationPreview
      );
    }
  }, [celebrationPreviewFetcher.data?.firstAssignmentCelebrationPreview]);

  useEffect(() => {
    if (!isTeacher) return;
    const fromUrl = searchParams.get('firstAssignment');
    const classFromUrl = searchParams.get('firstAssignmentClassId');
    if (fromUrl) {
      setFirstAssignmentCelebrationId(fromUrl);
      setFirstAssignmentCelebrationClassId(classFromUrl);
      setFirstAssignmentCelebrationOpen(true);
      writeFirstAssignmentCelebrationPending(fromUrl, classFromUrl);
      syncFirstAssignmentCelebrationPending(fromUrl, classFromUrl);
      const next = new URLSearchParams(searchParams);
      next.delete('firstAssignment');
      next.delete('firstAssignmentClassId');
      setSearchParams(next, { replace: true });
      return;
    }
    const pending = readFirstAssignmentCelebrationPending();
    if (pending) {
      setFirstAssignmentCelebrationId(pending);
      const pendingClass = readFirstAssignmentCelebrationPendingClassId();
      if (pendingClass) {
        setFirstAssignmentCelebrationClassId(pendingClass);
      }
    }
  }, [isTeacher, searchParams, setSearchParams]);

  useEffect(() => {
    if (
      firstAssignmentCelebrationOpen &&
      firstAssignmentCelebrationId &&
      !isFirstAssignmentCelebrationAcknowledged(firstAssignmentCelebrationId)
    ) {
      syncFirstAssignmentCelebrationPending(
        firstAssignmentCelebrationId,
        firstAssignmentCelebrationClassId ??
          celebrationPreview?.classId ??
          readFirstAssignmentCelebrationPendingClassId()
      );
    }
  }, [
    celebrationPreview?.classId,
    firstAssignmentCelebrationClassId,
    firstAssignmentCelebrationId,
    firstAssignmentCelebrationOpen,
  ]);

  if (isTeacher && freeUsage && loading) {
    return <TeachingAccessDashboardSkeleton />;
  }

  if (isTeacher) {
    const needsGradingCount = data.teacherWorkspaceClassStats.reduce(
      (total, klass) => total + (klass.ungradedCount ?? 0),
      0
    );
    const readyToReleaseCount = data.teacherWorkspaceClassStats.reduce(
      (total, klass) => total + (klass.gradedUnreleasedCount ?? 0),
      0
    );
    const classStarterType = data.assignmentCreationTypes.find(
      (type) => type.kind === 'class_starter'
    );
    const welcomeName = teacherFirstName(user.name ?? 'Teacher');
    // Getting started sits beside the first class card in both locked preview
    // and the approved free tier, so approval doesn't move it. Once the
    // teacher has graded, that same slot becomes a small announcements tile
    // (refer a colleague, Advocate Pack) instead of a full-width banner.
    const lockedPendingBanner = locked ? (
      <LockedDashboardPendingCard includeTourAnchor />
    ) : null;

    const gettingStartedTile = !freeUsage ? null : locked ? (
      <LockedDashboardGettingStarted />
    ) : freeTierShowGettingStartedChecklist(freeUsage) ? (
      <FreeAccountChecklist
        usage={freeUsage}
        classStarterAssignmentTypeId={classStarterType?.id}
      />
    ) : freeTierShowAdvocatePack(freeUsage) ? (
      <FreeTierAnnouncements onlyClass={data.teacherClassCards.length === 1} />
    ) : null;

    const dashboardSections = (
      <>
            <ClassesAtAGlance
              classes={data.teacherClassCards}
              totalClassCount={data.totalTeacherClassCount}
              afterFirstClassTile={gettingStartedTile}
              showAssignmentsTab={assignmentsEnabled}
              firstAssignmentCelebration={
                firstAssignmentCelebrationId &&
                firstAssignmentCelebrationOpen &&
                resolvedCelebrationPreview
                  ? {
                      open: true,
                      preview: resolvedCelebrationPreview,
                      onDismiss: dismissFirstAssignmentCelebration,
                    }
                  : undefined
              }
            />
            {assignmentsEnabled ? (
              <FreeAssignmentTiles
                usage={freeUsage}
                types={data.assignmentTileTypes}
                siteLicenseLockedAssignmentTiles={
                  data.siteLicenseLockedAssignmentTiles
                }
                teachingLocked={locked}
                createTriggerRef={createAssignmentTriggerRef}
                onCreate={(id) => {
                  if (locked) return;
                  navigateToNewAssignmentPage({ assignmentTypeId: id });
                }}
              />
            ) : null}
            {freeUsage?.gradingPause && !locked ? (
              <div>
                <h2 className="mb-4 text-lg font-bold">Grading</h2>
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
                  <p className="font-medium">
                    Grading assistant paused for{' '}
                    {Math.max(
                      1,
                      Math.ceil(
                        (new Date(freeUsage.gradingPause.retryAt).getTime() -
                          Date.now()) /
                          60000
                      )
                    )}{' '}
                    minutes
                  </p>
                  <p className="mt-1">
                    You hit the {freeUsage.gradingPause.window} limit of{' '}
                    {freeUsage.gradingPause.limit}. It picks back up at{' '}
                    <time dateTime={freeUsage.gradingPause.retryAt}>
                      {new Date(
                        freeUsage.gradingPause.retryAt
                      ).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </time>
                    .
                  </p>
                </div>
              </div>
            ) : !locked ? (
                <TeacherGradingAtAGlance
                  freeAccount={Boolean(freeUsage)}
                  licensedGradingBand={Boolean(freeUsage)}
                  teachingLocked={locked}
                  needsGradingCount={needsGradingCount}
                  readyToReleaseCount={readyToReleaseCount}
                />
            ) : null}
      </>
    );

    const showFirstAssignmentCelebration = Boolean(
      firstAssignmentCelebrationOpen &&
        firstAssignmentCelebrationId &&
        resolvedCelebrationPreview
    );

    return (
      <section
        data-testid="app._index"
        className={cn(
          'no-scrollbar flex h-full w-full flex-col overflow-y-scroll',
          freeTierStandardPageShellClassName()
        )}
      >
        <TeacherDashboardColumns
          pendingBanner={lockedPendingBanner}
          welcome={
            <h1 className="locked-home-welcome">
              Welcome, {welcomeName}!
              <span className="ml-3 inline-flex align-middle">
                <FirstAssignmentCelebrationReopenButton
                  syncKey={firstAssignmentCelebrationSyncKey}
                  onReopen={() => {
                    const pending =
                      firstAssignmentCelebrationId ??
                      readFirstAssignmentCelebrationPending();
                    if (pending) {
                      setFirstAssignmentCelebrationId(pending);
                      setFirstAssignmentCelebrationOpen(true);
                    }
                  }}
                />
              </span>
            </h1>
          }
        >
          {dashboardSections}
        </TeacherDashboardColumns>
        {showFirstAssignmentCelebration && (freeUsage || yawpOnAssignmentCreate) ? (
          <FirstAssignmentYawpCelebration />
        ) : null}
        <FirstAssignmentCelebrationScrim
          open={showFirstAssignmentCelebration}
          onDismiss={dismissFirstAssignmentCelebration}
        />
      </section>
    );
  }

  return (
    <>
      <section
        data-testid="app._index"
        className={`no-scrollbar flex h-full w-full flex-col overflow-y-scroll ${
          data.requiresClassCode ? 'pointer-events-none select-none' : ''
        }`}
      >
        <div className="flex w-full justify-between border-b bg-secondary">
          <div className="mx-auto w-full max-w-screen-lg p-3 sm:p-5">
            <div className="flex flex-col">
              <h2>Welcome, {user.name}!</h2>
              <p className="mt-3 max-w-full text-muted-foreground sm:max-w-[400px]">
                Welcome to your dashboard. Open a class to see your assignments
                and continue your writing.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto w-full max-w-screen-lg px-3 py-3 pb-24 sm:px-5">
          <div className="flex flex-col" data-tour="student-classes">
            <p className="my-2 text-foreground/60">Classes</p>
            {data.enrolledClasses.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {data.enrolledClasses.map((klass) => (
                  <StudentClassCard key={klass.id} klass={klass} />
                ))}
              </div>
            ) : (
              <NoDataPlaceholder
                title="No classes yet"
                subtitle="When your teacher adds you to a class, it will appear here."
              />
            )}
          </div>
          <StudentRecentlyGraded items={data.recentlyGraded} />
          {data.writingPracticeAssignments.length > 0 ? (
            <div className="mt-8 flex flex-col">
              <p className="my-2 text-foreground/60">Writing practice</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {data.writingPracticeAssignments.map((practice) => {
                  const remaining = practice.hasComposition
                    ? practice.problemCount - practice.masteredCount
                    : practice.problemCount - practice.doneCount;
                  const progressLabel = practice.hasComposition
                    ? `${practice.masteredCount} of ${practice.problemCount} mastered`
                    : `${practice.doneCount} of ${practice.problemCount} done`;
                  return (
                    <Link
                      to={`/app/writing-lessons/assigned/${practice.id}`}
                      key={practice.id}
                      data-testid="writing-practice-assignment-card"
                      className="flex h-full w-full flex-col rounded-lg border bg-muted text-left transition-shadow hover:shadow"
                    >
                      <div className="flex h-24 w-full flex-col justify-between rounded-t-lg bg-gradient-to-br from-primary/10 to-primary/25 px-3 py-2">
                        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-background/70 px-2 py-0.5 text-[11px] font-medium text-primary">
                          <PenLine className="h-3 w-3" />
                          Writing practice
                        </span>
                        <p className="text-xs font-medium text-foreground/80">
                          {remaining > 0
                            ? `${remaining} problem${remaining === 1 ? '' : 's'} left`
                            : 'All done — nice work!'}
                        </p>
                      </div>
                      <div className="flex flex-1 flex-col gap-1 p-3">
                        <h4 className="font-medium text-foreground/90">
                          {practice.title}
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          {progressLabel}
                          {practice.dueAt
                            ? ` • Due ${formatAssignmentDueDate(practice.dueAt)}`
                            : ''}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Grade {practice.classLabel.grade} • Period{' '}
                          {practice.classLabel.period}
                          {practice.classLabel.title
                            ? ` • ${practice.classLabel.title}`
                            : ''}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>
      {data.requiresClassCode ? <ClassCodeGate /> : null}
    </>
  );
}

type ClassCodeFetcherData =
  | {
      status: 'select';
      code: string;
      classes: Array<{ id: string; label: string }>;
    }
  | { status: 'enrolled' }
  | { fieldErrors?: { code?: string; classId?: string } };

function ClassCodeGate() {
  const [isMounted, setIsMounted] = useState(false);
  const fetcher = useFetcher<ClassCodeFetcherData>();
  const revalidator = useRevalidator();
  const result = fetcher.data;
  const needsSelection =
    result && 'status' in result && result.status === 'select';

  useEffect(() => {
    if (result && 'status' in result && result.status === 'enrolled') {
      revalidator.revalidate();
    }
  }, [result, revalidator]);

  const fieldErrors =
    result && 'fieldErrors' in result ? result.fieldErrors : undefined;

  useEffect(() => setIsMounted(true), []);

  // Radix portals render under document.body. Waiting until hydration keeps
  // the server and first client tree identical; the dashboard itself is
  // already pointer-inert while this mounts.
  if (!isMounted) return null;

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        hideClose
        overlayClassName="bg-background/50 backdrop-blur-sm"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {needsSelection ? 'Select your class' : 'Enter your class code'}
          </DialogTitle>
          <DialogDescription>
            {needsSelection
              ? 'Multiple classes use this code. Choose the class you are joining.'
              : 'Enter the code from your teacher to finish setting up your dashboard.'}
          </DialogDescription>
        </DialogHeader>

        <fetcher.Form
          method="post"
          action="/enter-code?modal=1"
          className="space-y-4"
        >
          {needsSelection ? (
            <>
              <input type="hidden" name="intent" value="assign-class" />
              <input type="hidden" name="code" value={result.code} />
              <label className="block space-y-2 text-sm font-medium">
                <span>Class</span>
                <select
                  name="classId"
                  required
                  autoFocus
                  className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  defaultValue=""
                >
                  <option value="" disabled>
                    Select a class
                  </option>
                  {result.classes.map((klass) => (
                    <option key={klass.id} value={klass.id}>
                      {klass.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <input type="hidden" name="intent" value="validate-code" />
              <label className="block space-y-2 text-sm font-medium">
                <span>Class code</span>
                <input
                  name="code"
                  required
                  autoFocus
                  autoComplete="off"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
            </>
          )}
          {fieldErrors?.code || fieldErrors?.classId ? (
            <p className="text-sm text-destructive" role="alert">
              {fieldErrors.code ?? fieldErrors.classId}
            </p>
          ) : null}
          <Button
            className="w-full"
            type="submit"
            disabled={fetcher.state !== 'idle'}
          >
            {fetcher.state !== 'idle'
              ? 'Checking…'
              : needsSelection
                ? 'Join class'
                : 'Continue'}
          </Button>
        </fetcher.Form>

        <DialogFooter>
          <Form method="post" action="/auth/logout" className="w-full">
            <Button variant="outline" className="w-full" type="submit">
              Sign out
            </Button>
          </Form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
