import type { OrganizationPlan } from '@app/prisma';
import { prisma } from '~/utils/db.server';
import {
  resolveSiteLicenseLockedAssignmentTiles,
  siteLicenseLockedAssignmentTypesWhere,
  type SiteLicenseLockedAssignmentTile,
} from '~/domain/free-tier/site-license-locked-assignment-tiles';

/**
 * Free-classroom orgs only receive the free bundle in organizationAssignmentType
 * (see provision-free-classroom). Locked tiles must match against the global
 * assignment-type catalog, not scope-filtered types the teacher can create.
 */
type SiteLicenseLockedAssignmentTilesClient = {
  assignmentType: {
    findMany: typeof prisma.assignmentType.findMany;
  };
};

/**
 * Grayed-out "site license only" tiles are hidden for now: free teachers see only
 * the assignments they can use. Flip to true to bring the locked tiles back.
 */
export const SHOW_SITE_LICENSE_LOCKED_TILES = false;

export async function loadSiteLicenseLockedAssignmentTiles(
  organization: Pick<{ plan: OrganizationPlan }, 'plan'>,
  client: SiteLicenseLockedAssignmentTilesClient = prisma,
  { show = SHOW_SITE_LICENSE_LOCKED_TILES }: { show?: boolean } = {}
): Promise<SiteLicenseLockedAssignmentTile[]> {
  if (!show) return [];
  if (organization.plan !== 'FREE_CLASSROOM') return [];

  const catalogTypes = await client.assignmentType.findMany({
    where: siteLicenseLockedAssignmentTypesWhere(),
    select: {
      id: true,
      title: true,
      kind: true,
      systemKey: true,
      ownerOrgId: true,
      ownerMembershipId: true,
      image: { select: { id: true } },
    },
    orderBy: { position: 'asc' },
  });

  return resolveSiteLicenseLockedAssignmentTiles(catalogTypes);
}
