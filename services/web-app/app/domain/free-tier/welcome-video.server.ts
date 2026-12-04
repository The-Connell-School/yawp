import { FREE_TIER_WELCOME_VIDEO_FLAG } from '~/domain/feature-flags/feature-flags';
import {
  isFeatureFlagEnabled,
  isFreeTierEnabled,
} from '~/domain/feature-flags/feature-flags.server';
import { getLockedPreviewApplication } from '~/domain/free-tier/locked-preview.server';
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
 * on. `checkWaiting` false skips the approval lookup for users with no free
 * tier application at all.
 */
export async function canSeeWelcomeVideo({
  userId,
  membershipId,
  membership,
  checkWaiting = true,
}: {
  userId: string;
  membershipId?: string | null;
  membership: Membership | null;
  checkWaiting?: boolean;
}): Promise<boolean> {
  const freeClassroomTeacher =
    membership?.role === 'TEACHER' &&
    membership.organization?.plan === 'FREE_CLASSROOM';
  if (!freeClassroomTeacher && !checkWaiting) return false;
  if (!(await isFreeTierEnabled())) return false;

  let waitingForApproval = false;
  let organizationId = membership?.organization?.id ?? null;
  if (!freeClassroomTeacher) {
    const application = await getLockedPreviewApplication(userId, membershipId);
    waitingForApproval =
      application != null && WAITING_STATUSES.includes(application.status);
    if (!waitingForApproval) return false;
    organizationId = application!.organizationId ?? organizationId;
  }

  return welcomeVideoAvailable({
    freeTierEnabled: true,
    flagEnabled: await isFeatureFlagEnabled(
      FREE_TIER_WELCOME_VIDEO_FLAG,
      organizationId
    ),
    role: membership?.role,
    plan: membership?.organization?.plan,
    waitingForApproval,
  });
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
  if (!(await canSeeWelcomeVideo(args))) return null;
  return { autoOpen: !(await hasSeenWelcomeVideo(args.userId)) };
}
