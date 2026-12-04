import type { ActionFunctionArgs } from 'react-router';
import { getMembershipId } from '~/cookies/membership-id.server';
import { getLockedPreviewApplication } from '~/domain/free-tier/locked-preview.server';
import {
  canSeeWelcomeVideo,
  recordWelcomeVideoSeen,
} from '~/domain/free-tier/welcome-video.server';
import { requireMembership, requireUserId } from '~/utils/auth.server';

/**
 * Records that Brian's welcome video opened on its own for this teacher, so
 * it never opens on its own again. The Help menu still replays it.
 */
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  const userId = await requireUserId(request);
  const membershipId = await getMembershipId(request);
  // A teacher waiting on approval may have no membership yet, so look for
  // the waiting application before asking for one.
  const waiting = await getLockedPreviewApplication(userId, membershipId);
  const membership = waiting ? null : await requireMembership(request, userId);
  if (!(await canSeeWelcomeVideo({ userId, membershipId, membership }))) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  await recordWelcomeVideoSeen(userId);
  return Response.json({ ok: true });
}
