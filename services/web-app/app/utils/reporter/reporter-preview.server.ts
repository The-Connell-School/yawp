/**
 * What a teacher who opens Reporter (or its "See how it works" tour) gets.
 *
 * - open: Reporter itself (paid plans, and approved free classrooms with
 *   monthly Reporter uses).
 * - locked: free-tier teachers who can't run reports yet. They see the
 *   Reporter card and can open the tour, so they know what it does before
 *   they can use it. The free-tier menu lists Reporter for them.
 * - hidden: everyone else. The page sends them home.
 */
import { isFreeTierInappV2Enabled } from '~/domain/free-tier/inapp-feature-gate.server';
import { prisma } from '~/utils/db.server';
import type { ReporterAccess } from './reporter-access.server';

export type ReporterLockVariant = 'pending' | 'site-license';

export type ReporterPreviewState =
  | { kind: 'open' }
  | { kind: 'locked'; variant: ReporterLockVariant }
  | { kind: 'hidden' };

export async function getReporterPreviewState(
  access: Pick<ReporterAccess, 'allowed' | 'isTeacher' | 'membership'>
): Promise<ReporterPreviewState> {
  if (access.allowed) return { kind: 'open' };
  if (
    !access.isTeacher ||
    !(await isFreeTierInappV2Enabled(access.membership))
  ) {
    return { kind: 'hidden' };
  }
  return {
    kind: 'locked',
    variant: await reporterLockVariant(access.membership.organization.id),
  };
}

/**
 * Before approval the card says Reporter unlocks after approval. An approved
 * free classroom without monthly Reporter uses sees the site-license card
 * instead, so it isn't told to wait for an approval it already has.
 */
async function reporterLockVariant(
  organizationId: string
): Promise<ReporterLockVariant> {
  const application = await prisma.freeTierApplication.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    select: { status: true },
  });
  return application?.status === 'APPROVED' ? 'site-license' : 'pending';
}
