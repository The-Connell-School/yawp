import { isThesisDrivenEssayTitle } from '~/domain/assignment-types/thesis-driven-essay';
import {
  FREE_CLASSROOM_ASSIGNMENT_KINDS,
  type FreeClassroomAssignmentQuotaKind,
} from '~/domain/free-tier/free-classroom-assignment-kinds';
import type { OrganizationPlan } from '@app/prisma';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';

function isEntitledFreeAssignmentKind(kind: string | null | undefined) {
  return Boolean(
    kind &&
      FREE_CLASSROOM_ASSIGNMENT_KINDS.includes(
        kind as FreeClassroomAssignmentQuotaKind
      )
  );
}

export type AssignmentTypeCatalogRow = {
  id: string;
  title: string;
  kind?: string | null;
  systemKey?: string | null;
  ownerOrgId?: string | null;
  ownerMembershipId?: string | null;
  image?: { id: string } | null;
};

export type SiteLicenseLockedAssignmentTile = {
  key: string;
  label: string;
  assignmentTypeId: string;
  imageId?: string | null;
};

/** User-facing labels for locked tiles (never sourced from assignment type titles). */
export const SITE_LICENSE_LOCKED_TILE_LABELS = {
  thesis_driven_essay: 'Thesis-Driven Essay',
  daily_pages: 'Short Response',
  act_writing: 'ACT Writing Practice',
  ap_history: 'AP History',
  ap_english: 'AP English Lang/Lit',
} as const;

/**
 * Platform titles that make the one AP English Lang/Lit tile (Brian, Dec 2
 * 2026: one card for both courses). The first title listed that exists wins.
 */
export const PLATFORM_AP_ENGLISH_TITLES = [
  'AP English Lang/Lit',
  'AP English Language and Literature',
  'AP English Language',
  'AP English Literature',
] as const;

const PLATFORM_AP_ENGLISH_TITLES_NORMALIZED = PLATFORM_AP_ENGLISH_TITLES.map(
  (title) => title.toLowerCase()
);

/** Canonical platform ACT assignment type titles (prod-fidelity + migration). */
export const PLATFORM_ACT_WRITING_TITLES = [
  'ACT Writing Section',
  'ACT Writing Section ',
  'ACT Writing',
] as const;

export const PLATFORM_ACT_WRITING_TITLES_NORMALIZED =
  PLATFORM_ACT_WRITING_TITLES.map((title) => title.trim().toLowerCase());

function normalizedAssignmentTypeTitle(title: string) {
  return title.trim().toLowerCase();
}

function isPlatformOwned(type: AssignmentTypeCatalogRow) {
  return type.ownerOrgId == null && type.ownerMembershipId == null;
}

function isPlatformActWritingType(type: AssignmentTypeCatalogRow) {
  if (!isPlatformOwned(type)) return false;
  if (type.kind === 'act_writing') return true;
  return PLATFORM_ACT_WRITING_TITLES_NORMALIZED.includes(
    normalizedAssignmentTypeTitle(type.title)
  );
}

type LockedSpec = {
  key: keyof typeof SITE_LICENSE_LOCKED_TILE_LABELS;
  matches: (type: AssignmentTypeCatalogRow) => boolean;
  /** Lower wins when several types match; catalog order breaks ties. */
  rank?: (type: AssignmentTypeCatalogRow) => number;
  allowOrgOwned?: boolean;
};

/** Brian 2026-10-18: premium types surfaced as locked tiles on the free dashboard. */
const LOCKED_ASSIGNMENT_SPECS: LockedSpec[] = [
  {
    key: 'thesis_driven_essay',
    matches: (type) =>
      isPlatformOwned(type) && isThesisDrivenEssayTitle(type.title),
  },
  {
    key: 'daily_pages',
    matches: (type) => isPlatformOwned(type) && type.kind === 'daily_pages',
  },
  {
    key: 'act_writing',
    matches: (type) => isPlatformActWritingType(type),
  },
  {
    // One AP History Essay type carries AP U.S., European and World History.
    // Its systemKey is unique, and its seed files it under the seeding org,
    // so ownership doesn't matter here.
    key: 'ap_history',
    matches: (type) => type.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY,
    allowOrgOwned: true,
  },
  {
    key: 'ap_english',
    matches: (type) =>
      isPlatformOwned(type) &&
      PLATFORM_AP_ENGLISH_TITLES_NORMALIZED.includes(
        normalizedAssignmentTypeTitle(type.title)
      ),
    rank: (type) =>
      PLATFORM_AP_ENGLISH_TITLES_NORMALIZED.indexOf(
        normalizedAssignmentTypeTitle(type.title)
      ),
  },
];

function findLockedAssignmentTypeForSpec(
  catalogTypes: AssignmentTypeCatalogRow[],
  spec: LockedSpec
) {
  const matches = catalogTypes.filter((type) => {
    if (!spec.allowOrgOwned && !isPlatformOwned(type)) return false;
    return spec.matches(type);
  });
  const rank = spec.rank;
  if (!rank) return matches[0];
  return matches.reduce<AssignmentTypeCatalogRow | undefined>(
    (best, type) => (best && rank(best) <= rank(type) ? best : type),
    undefined
  );
}

/** Rows loaded for locked-tile resolution (platform identities + AP History systemKey). */
export function siteLicenseLockedAssignmentTypesWhere() {
  const platformIdentityOr = [
    { kind: 'daily_pages' },
    { kind: 'act_writing' },
    ...PLATFORM_ACT_WRITING_TITLES.map((title) => ({
      title: { equals: title, mode: 'insensitive' as const },
    })),
    {
      title: {
        equals: 'The Thesis-Driven Essay',
        mode: 'insensitive' as const,
      },
    },
    ...PLATFORM_AP_ENGLISH_TITLES.map((title) => ({
      title: { equals: title, mode: 'insensitive' as const },
    })),
  ];

  return {
    archivedAt: null,
    OR: [
      { ownerOrgId: null, ownerMembershipId: null, OR: platformIdentityOr },
      // AP History is owned by the org its seed ran under; see its spec.
      { systemKey: AP_HISTORY_ASSIGNMENT_TYPE_KEY },
    ],
  };
}

/** @deprecated use siteLicenseLockedAssignmentTypesWhere */
export const siteLicenseLockedPlatformAssignmentTypesWhere =
  siteLicenseLockedAssignmentTypesWhere;

export function resolveSiteLicenseLockedAssignmentTiles(
  catalogTypes: AssignmentTypeCatalogRow[]
): SiteLicenseLockedAssignmentTile[] {
  const tiles: SiteLicenseLockedAssignmentTile[] = [];
  for (const spec of LOCKED_ASSIGNMENT_SPECS) {
    const match = findLockedAssignmentTypeForSpec(catalogTypes, spec);
    if (!match) continue;
    if (isEntitledFreeAssignmentKind(match.kind)) continue;
    tiles.push({
      key: spec.key,
      label: SITE_LICENSE_LOCKED_TILE_LABELS[spec.key],
      assignmentTypeId: match.id,
      imageId: match.image?.id ?? null,
    });
  }
  return tiles;
}

export function siteLicenseLockedAssignmentTilesForOrganization(
  organization: Pick<{ plan: OrganizationPlan }, 'plan'>,
  catalogTypes: AssignmentTypeCatalogRow[]
): SiteLicenseLockedAssignmentTile[] {
  if (organization.plan !== 'FREE_CLASSROOM') return [];
  return resolveSiteLicenseLockedAssignmentTiles(catalogTypes);
}

/** Whether an assignment type appears as a site-license-only locked carousel tile. */
/** Approved (and pending) free teachers may open locked site-license type pages without entitlement. */
export function freeClassroomSiteLicenseLockedBrowseAllowed(
  organizationPlan: OrganizationPlan,
  type: Pick<
    AssignmentTypeCatalogRow,
    'title' | 'kind' | 'systemKey' | 'ownerOrgId' | 'ownerMembershipId'
  >
) {
  return (
    organizationPlan === 'FREE_CLASSROOM' &&
    assignmentTypeMatchesSiteLicenseLockedTile(type)
  );
}

export function assignmentTypeMatchesSiteLicenseLockedTile(
  type: Pick<
    AssignmentTypeCatalogRow,
    'title' | 'kind' | 'systemKey' | 'ownerOrgId' | 'ownerMembershipId'
  >
): boolean {
  if (isEntitledFreeAssignmentKind(type.kind)) return false;
  const row: AssignmentTypeCatalogRow = {
    id: '',
    title: type.title,
    kind: type.kind,
    systemKey: type.systemKey ?? null,
    ownerOrgId: type.ownerOrgId ?? null,
    ownerMembershipId: type.ownerMembershipId ?? null,
  };
  return LOCKED_ASSIGNMENT_SPECS.some((spec) => {
    if (!spec.allowOrgOwned && !isPlatformOwned(row)) return false;
    return spec.matches(row);
  });
}
