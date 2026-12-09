import {
  FREE_TIER_WELCOME_VIDEO_FLAG,
  SCHOOL_TEACHER_TOURS_FLAG,
} from '~/domain/feature-flags/feature-flags';
import {
  isFeatureFlagEnabled,
  isFreeTierEnabled,
} from '~/domain/feature-flags/feature-flags.server';
import { getLockedPreviewApplication } from '~/domain/free-tier/locked-preview.server';
import { startSchoolTeacherTours } from '~/domain/guided-tours/school-teacher-tours.server';
import { isSchoolTeacher } from '~/domain/guided-tours/tours';
import { prisma } from '~/utils/db.server';
import { WELCOME_VIDEO_SEEN_ROW_ID, welcomeVideoAvailable } from './welcome-video';

type Membership = {
  role: string;
  organization?: { id?: string; plan?: string | null } | null;
};

/** Sent to the administrator and not yet approved: the locked dashboard. */
const WAITING_STATUSES = ['SENT', 'MANUAL_REVIEW'];

/**
 * Whether this user gets the welcome video: a free classroom teacher, or a
 * teacher waiting on approval, with the free tier and the welcome video flag
 * on; or a teacher at a paid school with the school teacher tours flag on. `checkWaiting` false skips the approval lookup for users with no free
 * tier application at all.
 */
export async function canSeeWelcomeVideo(args: {
  userId: string;
  membershipId?: string | null;
  membership: Membership | null;
  checkWaiting?: boolean;
}): Promise<boolean> {
  return (await welcomeVideoAudience(args)) != null;
}

/** Which rules give this user the video, or null when it is not for them. */
async function welcomeVideoAudience({
  userId,
  membershipId,
  membership,
  checkWaiting = true,
}: {
  userId: string;
  membershipId?: string | null;
  membership: Membership | null;
  checkWaiting?: boolean;
}): Promise<'free' | 'school' | null> {
  const freeClassroomTeacher =
    membership?.role === 'TEACHER' &&
    membership.organization?.plan === 'FREE_CLASSROOM';
  const schoolTeacher =
    membership != null &&
    isSchoolTeacher({ role: membership.role, plan: membership.organization?.plan });
  if (!freeClassroomTeacher && !schoolTeacher && !checkWaiting) return null;

  // A teacher waiting on a free classroom keeps the free tier's rules, even
  // when their current membership is at a paid school.
  let application: Awaited<ReturnType<typeof getLockedPreviewApplication>> = null;
  if (!freeClassroomTeacher && checkWaiting) {
    application = await getLockedPreviewApplication(userId, membershipId);
  }
  const waitingForApproval =
    application != null && WAITING_STATUSES.includes(application.status);

  // A teacher at a paid school gets it with the school teacher tours flag
  // (Brian, Dec 9), free tier or not.
  if (schoolTeacher && !waitingForApproval) {
    return (await isFeatureFlagEnabled(
      SCHOOL_TEACHER_TOURS_FLAG,
      membership!.organization?.id ?? null
    ))
      ? 'school'
      : null;
  }
  if (!freeClassroomTeacher && !waitingForApproval) return null;
  if (!(await isFreeTierEnabled())) return null;

  const organizationId = waitingForApproval
    ? (application!.organizationId ?? membership?.organization?.id ?? null)
    : (membership?.organization?.id ?? null);
  return welcomeVideoAvailable({
    freeTierEnabled: true,
    flagEnabled: await isFeatureFlagEnabled(
      FREE_TIER_WELCOME_VIDEO_FLAG,
      organizationId
    ),
    role: membership?.role,
    plan: membership?.organization?.plan,
    waitingForApproval,
  })
    ? 'free'
    : null;
}

/** True once the video has opened on its own for this user. */
export async function hasSeenWelcomeVideo(userId: string) {
  const row = await prisma.userTour.findUnique({
    where: { userId_tourId: { userId, tourId: WELCOME_VIDEO_SEEN_ROW_ID } },
    select: { status: true },
  });
  return row != null;
}

/**
 * Record that the video opened on its own, so it never does again. ON
 * CONFLICT DO NOTHING: a second tab opening it at the same time is harmless.
 */
export async function recordWelcomeVideoSeen(userId: string) {
  await prisma.userTour.createMany({
    data: [{ userId, tourId: WELCOME_VIDEO_SEEN_ROW_ID, status: 'completed' }],
    skipDuplicates: true,
  });
}

/**
 * What the app shell needs: null when the video is not for this user, or
 * whether it should open on its own on this page load.
 */
export async function loadWelcomeVideo(args: {
  userId: string;
  membershipId?: string | null;
  membership: Membership;
  checkWaiting: boolean;
}): Promise<{ autoOpen: boolean } | null> {
  const audience = await welcomeVideoAudience(args);
  if (!audience) return null;
  // A school teacher already giving assignments has the video's seen row
  // written here, so it waits in Help instead of opening on its own.
  if (audience === 'school') await startSchoolTeacherTours(args.userId);
  return { autoOpen: !(await hasSeenWelcomeVideo(args.userId)) };
}
