/**
 * "See how it works" for The Thesis-Driven Essay, and for Prewriting, Thesis
 * Statement, Class Starter and Exit Ticket (their own shorter guides): the
 * access check and what each page needs. The pages are thesis-essay-guide.tsx,
 * writing-step-guide.tsx, class-starter-guide.tsx and exit-ticket-guide.tsx.
 *
 * With Brian's landing pages on (`assignment-type-landing-v2`) the four
 * shorter guides open with How to Teach It (no video, Brian, Nov 28), and
 * Exit Ticket has a guide at all (Kevin, Nov 10). Off: as before.
 */
import { redirect, type LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { assignmentTypeGuideBackNavigation } from '~/domain/assignment-types/assignment-type-guide-back-navigation';
import { assignmentTypeHasHowItWorksGuide } from '~/domain/assignment-types/assignment-type-how-it-works';
import { assignmentTypeAvailableForTeacher } from '~/domain/assignment-types/available-for-teacher.server';
import { howItWorksGuideFor } from '~/domain/assignment-types/how-it-works-guide';
import { EXIT_TICKET_ASSIGNMENT_TYPE_KIND } from '~/domain/assignment-types/exit-ticket';
import { isExitTicketGradingV2RolloutEnabled } from '~/domain/assignment-types/exit-ticket-grading-v2-gate.server';
import { getAssignmentTypeLandingFlags } from '~/domain/assignment-types/landing-page-gate.server';
import { LOCKED_PREVIEW_APP_HOME } from '~/domain/free-tier/locked-preview';
import { userHasPendingFreeTierTeachingLock } from '~/domain/free-tier/locked-preview.server';
import {
  assignmentTypeMatchesSiteLicenseLockedTile,
  freeClassroomSiteLicenseLockedBrowseAllowed,
} from '~/domain/free-tier/site-license-locked-assignment-tiles';
import { isAssignmentTypeHowToTeachLockedForTeacher } from '~/domain/free-tier/site-license-how-to-teach.server';
import {
  HowToTeachLockMessageProvider,
  howToTeachLockMessage,
} from '~/components/free-tier/site-license-how-to-teach-lock';
import { isThesisDrivenEssayTitle } from '~/domain/assignment-types/thesis-driven-essay';
import {
  findThesisEssayCourse,
  tutorialHrefs,
} from '~/domain/teacher-trainings/thesis-essay-course.server';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { getLessonMaterialsForAssignmentType } from '~/domain/assignment-types/lesson-materials.server';
import {
  isWritingStepKind,
  WRITING_STEP_COPY,
} from '../app.assignment-types.$id/about-writing-step/content';
import { ClassStarterGuide } from './class-starter-guide';
import { ExitTicketGuide } from './exit-ticket-guide';
import { ThesisEssayGuide } from './thesis-essay-guide';
import { WritingStepGuide } from './writing-step-guide';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  if (profile.role !== 'TEACHER') throw redirect('/app');

  const assignmentTypeId = params.id ?? '';
  const pagePath = `/app/assignment-types/${assignmentTypeId}`;
  const teachingLocked = await userHasPendingFreeTierTeachingLock(userId);

  const assignmentType = await prisma.assignmentType.findFirst({
    where: { id: assignmentTypeId, archivedAt: null },
    select: { id: true, title: true, kind: true, systemKey: true },
  });
  if (!assignmentType) throw redirect(LOCKED_PREVIEW_APP_HOME);

  const lockedPreviewGuideBrowse =
    teachingLocked &&
    (assignmentTypeHasHowItWorksGuide(assignmentType) ||
      assignmentTypeMatchesSiteLicenseLockedTile({
        title: assignmentType.title,
        kind: assignmentType.kind,
        systemKey: assignmentType.systemKey,
      }));

  const siteLicenseGuideBrowse = freeClassroomSiteLicenseLockedBrowseAllowed(
    profile.organization.plan,
    assignmentType
  );

  // The same access check as the assignment type page — except pending teachers
  // browsing How It Works for bundle or site-license tiles, and approved free
  // teachers browsing locked site-license types.
  const available = await assignmentTypeAvailableForTeacher({
    assignmentTypeId,
    membershipId: profile.id,
    organizationId: profile.organization.id,
  });
  if (!available && !lockedPreviewGuideBrowse && !siteLicenseGuideBrowse) {
    throw redirect(LOCKED_PREVIEW_APP_HOME);
  }

  const siteLicenseLocked = await isAssignmentTypeHowToTeachLockedForTeacher({
    organizationPlan: profile.organization.plan,
    assignmentTypeId: assignmentType.id,
  });
  // Waiting on approval: decks, tutorials and downloads stay locked here too
  // (Brian, Nov 28). The tap says which: approval or a site license.
  const howToTeachAssetsLocked = siteLicenseLocked || teachingLocked;

  const { v2 } = await getAssignmentTypeLandingFlags(profile.organization.id);
  const lockedPreviewBack = () =>
    teachingLocked ? LOCKED_PREVIEW_APP_HOME : pagePath;
  const back = assignmentTypeGuideBackNavigation(
    teachingLocked,
    pagePath,
    assignmentType.title?.trim() || 'Assignment'
  );

  if (isWritingStepKind(assignmentType.kind)) {
    return {
      guide: 'writing-step' as const,
      kind: assignmentType.kind,
      backTo: back.backTo,
      backLabel: back.backLabel,
      pagePath,
      teachingLocked,
      v2,
      howToTeachAssetsLocked,
      siteLicenseLocked,
      lesson: await getLessonMaterialsForAssignmentType(
        assignmentType.kind,
        profile.id
      ),
      lessonVideos: v2
        ? tutorialHrefs(assignmentTypeId, await findThesisEssayCourse(profile.id))
        : {},
    };
  }
  if (assignmentType.kind === EXIT_TICKET_ASSIGNMENT_TYPE_KIND) {
    if (!v2) throw redirect(pagePath);
    return {
      guide: 'exit-ticket' as const,
      pagePath,
      teachingLocked,
      howToTeachAssetsLocked,
      siteLicenseLocked,
      gradingV2: await isExitTicketGradingV2RolloutEnabled(),
    };
  }
  const titleGuide = howItWorksGuideFor(assignmentType.title);
  if (titleGuide === 'class-starter') {
    return {
      guide: 'class-starter' as const,
      backTo: back.backTo,
      backLabel: back.backLabel,
      pagePath,
      teachingLocked,
      v2,
      howToTeachAssetsLocked,
      siteLicenseLocked,
    };
  }
  if (titleGuide === 'daily-pages') {
    throw redirect(lockedPreviewBack());
  }
  if (!isThesisDrivenEssayTitle(assignmentType.title)) {
    throw redirect(lockedPreviewBack());
  }

  const course = await findThesisEssayCourse(profile.id);

  return {
    guide: 'thesis-essay' as const,
    backTo: back.backTo,
    backLabel: back.backLabel,
    pagePath,
    teachingLocked,
    coursePath: course?.coursePath ?? null,
    howToTeachAssetsLocked,
    siteLicenseLocked,
  };
}

export default function HowItWorksRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <HowToTeachLockMessageProvider
      message={howToTeachLockMessage({
        siteLicense: data.siteLicenseLocked,
        teachingLocked: data.teachingLocked,
      })}
    >
      <HowItWorksGuide data={data} />
    </HowToTeachLockMessageProvider>
  );
}

function HowItWorksGuide({
  data,
}: {
  data: ReturnType<typeof useLoaderData<typeof loader>>;
}) {
  if (data.guide === 'writing-step') {
    return (
      <WritingStepGuide
        kind={data.kind}
        copy={WRITING_STEP_COPY[data.kind]}
        backTo={data.backTo}
        backLabel={data.backLabel}
        pagePath={data.pagePath}
        teachingLocked={data.teachingLocked}
        lesson={data.lesson}
        v2={data.v2}
        lessonVideos={data.lessonVideos}
        howToTeachAssetsLocked={data.howToTeachAssetsLocked}
      />
    );
  }
  if (data.guide === 'class-starter') {
    return (
      <ClassStarterGuide
        backTo={data.backTo}
        backLabel={data.backLabel}
        pagePath={data.pagePath}
        teachingLocked={data.teachingLocked}
        v2={data.v2}
        howToTeachAssetsLocked={data.howToTeachAssetsLocked}
      />
    );
  }
  if (data.guide === 'exit-ticket') {
    return (
      <ExitTicketGuide
        pagePath={data.pagePath}
        teachingLocked={data.teachingLocked}
        howToTeachAssetsLocked={data.howToTeachAssetsLocked}
        gradingV2={data.gradingV2}
      />
    );
  }
  return (
    <ThesisEssayGuide
      backTo={data.backTo}
      backLabel={data.backLabel}
      pagePath={data.pagePath}
      teachingLocked={data.teachingLocked}
      coursePath={data.coursePath}
      howToTeachAssetsLocked={data.howToTeachAssetsLocked}
    />
  );
}
