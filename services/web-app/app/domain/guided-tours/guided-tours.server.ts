import { createHash } from 'node:crypto';
import { authSessionStorage } from '~/cookie-session-storages/authentication.server';
import { isFeatureFlagEnabled, isFreeTierEnabled } from '~/domain/feature-flags/feature-flags.server';
import {
  GUIDED_TOURS_FLAG,
  SCHOOL_TEACHER_TOURS_FLAG,
} from '~/domain/feature-flags/feature-flags';
import { WELCOME_VIDEO_SEEN_ROW_ID } from '~/domain/free-tier/welcome-video';
import { prisma } from '~/utils/db.server';
import {
  AUTO_WELCOME_SUPPRESSED_TOUR_ID,
  guidedToursAvailable,
  isSchoolTeacher,
  isTourId,
  type TourAudience,
  type TourId,
  type TourStatus,
} from './tours';
import {
  SCHOOL_TOURS_START_ROW_ID,
  startSchoolTeacherTours,
} from './school-teacher-tours.server';

/**
 * Tours the user has finished; their welcome cards stay closed for good. A
 * skipped tour is not here: it greets them again at their next login.
 */
export async function loadFinishedTourIds(userId: string): Promise<TourId[]> {
  const rows = await prisma.userTour.findMany({
    where: { userId, status: 'completed' },
    select: { tourId: true },
  });
  return rows
    .map((row) => row.tourId)
    .filter((id): id is TourId => isTourId(id) && id !== AUTO_WELCOME_SUPPRESSED_TOUR_ID);
}

export async function loadDismissedTourIds(userId: string): Promise<TourId[]> {
  const rows = await prisma.userTour.findMany({
    where: { userId, status: 'dismissed' },
    select: { tourId: true },
  });
  return rows
    .map((row) => row.tourId)
    .filter((id): id is TourId => isTourId(id) && id !== AUTO_WELCOME_SUPPRESSED_TOUR_ID);
}

export async function loadAutoWelcomeSuppressed(userId: string) {
  const row = await prisma.userTour.findUnique({
    where: {
      userId_tourId: { userId, tourId: AUTO_WELCOME_SUPPRESSED_TOUR_ID },
    },
    select: { status: true },
  });
  return row?.status === 'completed';
}

/** Store how the user left a tour. A finished tour is never marked skipped. */
export async function recordTourOutcome(
  userId: string,
  tourId: TourId,
  outcome: TourStatus
) {
  if (outcome === 'dismissed') {
    // ON CONFLICT DO NOTHING: a late Skip must never overwrite Finish from
    // another tab, even when both requests started with no progress row.
    await prisma.userTour.createMany({
      data: [{ userId, tourId, status: outcome }],
      skipDuplicates: true,
    });
    return;
  }
  await prisma.userTour.upsert({
    where: { userId_tourId: { userId, tourId } },
    create: { userId, tourId, status: outcome },
    update: { status: outcome },
  });
}

/**
 * Forget every tour the user finished or skipped, so each page greets them
 * again. The welcome video's row stays: it opens on its own only once. So
 * does a school teacher's start row, so their welcome cards come back too.
 */
export async function resetTours(userId: string) {
  await prisma.userTour.deleteMany({
    where: {
      userId,
      tourId: { notIn: [WELCOME_VIDEO_SEEN_ROW_ID, SCHOOL_TOURS_START_ROW_ID] },
    },
  });
}

/**
 * What a page needs to show tours: the finished tours for a free classroom
 * teacher while the free tier is on, or for a school teacher while the school
 * teacher tours flag is on for their school; null for everyone else.
 */
export async function loadGuidedTours(
  userId: string,
  membership: { role: string; organization?: { id?: string; plan?: string | null } | null },
  request: Request
): Promise<{
  finishedTourIds: TourId[];
  storageScope: string;
  waitingForApproval: boolean;
  autoWelcomeSuppressed: boolean;
  dismissedTourIds: TourId[];
  audience: TourAudience;
} | null> {
  const plan = membership.organization?.plan;
  const organizationId = membership.organization?.id;
  const schoolTeacher = isSchoolTeacher({ role: membership.role, plan });
  // Only free classroom members and school teachers can see tours; skip the
  // flag reads for everyone else.
  if (
    !guidedToursAvailable({
      freeTierEnabled: true,
      schoolTeacherToursEnabled: true,
      role: membership.role,
      plan,
    })
  ) {
    return null;
  }
  if (schoolTeacher) {
    if (!(await isFeatureFlagEnabled(SCHOOL_TEACHER_TOURS_FLAG, organizationId))) return null;
    // A teacher waiting on a free classroom gets only the waiting tour,
    // through loadWaitingPreviewTours, wherever their membership sits.
    if (await isWaitingForApproval(userId)) return null;
  } else if (!(await isFreeTierEnabled()) ||
      !(await isFeatureFlagEnabled(GUIDED_TOURS_FLAG, organizationId))) return null;
  const session = await authSessionStorage.getSession(request.headers.get('cookie'));
  const sessionId = session.get('sessionId');
  if (typeof sessionId !== 'string') return null;
  const storageScope = createHash('sha256').update(`${userId}:${sessionId}`).digest('hex');
  // Decides once whether this school teacher is new or already teaching,
  // before their progress is read.
  if (schoolTeacher) await startSchoolTeacherTours(userId);
  const [finishedTourIds, dismissedTourIds, autoWelcomeSuppressed] = await Promise.all([
    loadFinishedTourIds(userId),
    loadDismissedTourIds(userId),
    loadAutoWelcomeSuppressed(userId),
  ]);
  return {
    finishedTourIds,
    dismissedTourIds,
    autoWelcomeSuppressed,
    storageScope,
    audience:
      membership.role === 'STUDENT'
        ? ('student' as const)
        : schoolTeacher
          ? ('school-teacher' as const)
          : ('teacher' as const),
    waitingForApproval:
      membership.role === 'STUDENT' || schoolTeacher
        ? false
        : await isWaitingForApproval(userId),
  };
}

/**
 * Sent to the administrator and not yet approved: the teacher browses a locked
 * dashboard and can record only the `waiting-preview` tour. Same statuses as
 * the locked teaching-access banner and the tour API's waiting branch.
 */
async function isWaitingForApproval(userId: string) {
  const application = await prisma.freeTierApplication.findFirst({
    where: { userId },
    select: { status: true },
  });
  return (
    application != null && ['SENT', 'MANUAL_REVIEW'].includes(application.status)
  );
}


/** The existing approval gate establishes teacher identity without provisioning a membership. */
export async function loadWaitingPreviewTours(
  userId: string,
  application: { status: string; organizationId: string | null },
  request: Request
) {
  if (!['SENT', 'MANUAL_REVIEW'].includes(application.status) ||
      !(await isFreeTierEnabled()) ||
      !(await isFeatureFlagEnabled(GUIDED_TOURS_FLAG, application.organizationId ?? undefined))) return null;
  const session = await authSessionStorage.getSession(request.headers.get('cookie'));
  if (session.get('impersonationMode') === 'read-only') return null;
  const sessionId = session.get('sessionId');
  if (typeof sessionId !== 'string') return null;
  return {
    finishedTourIds: (await loadFinishedTourIds(userId)).filter(id => id === 'waiting-preview'),
    storageScope: createHash('sha256').update(`${userId}:${sessionId}`).digest('hex'),
  };
}
