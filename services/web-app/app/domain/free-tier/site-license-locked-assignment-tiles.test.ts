import { expect, test } from 'bun:test';
import {
  freeClassroomSiteLicenseLockedBrowseAllowed,
  resolveSiteLicenseLockedAssignmentTiles,
  siteLicenseLockedAssignmentTilesForOrganization,
} from './site-license-locked-assignment-tiles';

const catalog = [
  {
    id: 'thesis-driven',
    title: 'The Thesis-Driven Essay',
    kind: null,
    systemKey: null,
  },
  {
    id: 'daily',
    title: 'Daily Pages',
    kind: 'daily_pages',
    systemKey: null,
  },
  {
    id: 'act',
    title: 'ACT Writing Section',
    kind: 'act_writing',
    systemKey: null,
  },
  {
    id: 'starter',
    title: 'Class Starter',
    kind: 'class_starter',
    systemKey: null,
  },
  {
    id: 'prewriting',
    title: 'Prewriting',
    kind: 'prewriting',
    systemKey: null,
  },
];

test('orders locked tiles and skips free-bundle kinds', () => {
  const tiles = resolveSiteLicenseLockedAssignmentTiles(catalog);
  expect(tiles.map((tile) => tile.key)).toEqual(['daily_pages', 'act_writing']);
  expect(tiles[0]?.label).toBe('Short Response');
});

test('the Thesis-Driven Essay is no longer a locked tile (Brian, Dec 2)', () => {
  for (const kind of [null, 'thesis_driven_essay']) {
    const tiles = resolveSiteLicenseLockedAssignmentTiles([
      { id: 'tde', title: 'The Thesis-Driven Essay', kind, systemKey: null },
    ]);
    expect(tiles).toEqual([]);
    expect(
      freeClassroomSiteLicenseLockedBrowseAllowed('FREE_CLASSROOM', {
        title: 'The Thesis-Driven Essay',
        kind,
        systemKey: null,
      })
    ).toBe(false);
  }
});

test('returns no tiles for paid organizations', () => {
  expect(
    siteLicenseLockedAssignmentTilesForOrganization(
      { plan: 'SCHOOL' },
      catalog
    )
  ).toEqual([]);
});

test('skips specs with no matching assignment type in the catalog', () => {
  const tiles = resolveSiteLicenseLockedAssignmentTiles(
    catalog.filter((type) => type.kind !== 'act_writing')
  );
  expect(tiles.some((tile) => tile.key === 'act_writing')).toBe(false);
  expect(tiles.some((tile) => tile.key === 'ap_english')).toBe(false);
});

test('org-owned act title decoy does not win over the platform act_writing kind', () => {
  const tiles = resolveSiteLicenseLockedAssignmentTiles([
    {
      id: 'decoy',
      title: 'Spring ACT Writing Unit',
      kind: null,
      systemKey: null,
      ownerOrgId: null,
      ownerMembershipId: null,
    },
    {
      id: 'platform-act',
      title: 'ACT Writing Section',
      kind: 'act_writing',
      systemKey: null,
      ownerOrgId: null,
      ownerMembershipId: null,
    },
  ]);
  const actTile = tiles.find((tile) => tile.key === 'act_writing');
  expect(actTile?.assignmentTypeId).toBe('platform-act');
  expect(actTile?.label).toBe('ACT Writing Practice');
});

test('org-owned act_writing kind does not become the locked act tile', () => {
  const tiles = resolveSiteLicenseLockedAssignmentTiles([
    {
      id: 'org-act',
      title: 'School ACT clone',
      kind: 'act_writing',
      systemKey: null,
      ownerOrgId: 'school-org',
      ownerMembershipId: null,
    },
    {
      id: 'platform-act',
      title: 'ACT Writing Section',
      kind: null,
      systemKey: null,
      ownerOrgId: null,
      ownerMembershipId: null,
    },
  ]);
  expect(tiles.find((tile) => tile.key === 'act_writing')?.assignmentTypeId).toBe(
    'platform-act'
  );
});

test('free classroom teachers may browse locked site-license types without entitlement', () => {
  expect(
    freeClassroomSiteLicenseLockedBrowseAllowed('FREE_CLASSROOM', {
      title: 'ACT Writing Section',
      kind: 'act_writing',
      systemKey: null,
    })
  ).toBe(true);
  expect(
    freeClassroomSiteLicenseLockedBrowseAllowed('SCHOOL', {
      title: 'ACT Writing Section',
      kind: 'act_writing',
      systemKey: null,
    })
  ).toBe(false);
  expect(
    freeClassroomSiteLicenseLockedBrowseAllowed('FREE_CLASSROOM', {
      title: 'Class Starter',
      kind: 'class_starter',
      systemKey: null,
    })
  ).toBe(false);
});

// Brian, Dec 2 2026: the locked cards are Short Response, ACT Writing, one AP
// History card and one AP English Lang/Lit card.
test('one AP History tile for the AP History Essay, whoever owns it', () => {
  // Its seed files the type under the org it ran for, so it is org-owned.
  const tiles = resolveSiteLicenseLockedAssignmentTiles([
    {
      id: 'ap-history',
      title: 'AP History Essay',
      kind: null,
      systemKey: 'ap_history_essay',
      ownerOrgId: 'seed-org',
      ownerMembershipId: null,
    },
  ]);
  expect(tiles).toEqual([
    {
      key: 'ap_history',
      label: 'AP History',
      assignmentTypeId: 'ap-history',
      imageId: null,
    },
  ]);
});

test('one AP English Lang/Lit tile, whichever AP English type exists', () => {
  for (const title of [
    'AP English Lang/Lit',
    'AP English Language and Literature',
    'AP English Language',
    'AP English Literature',
  ]) {
    const tiles = resolveSiteLicenseLockedAssignmentTiles([
      { id: 'ap-english', title, kind: null, systemKey: null },
      { id: 'ap-lit', title: 'AP English Literature', kind: null, systemKey: null },
    ]);
    expect(tiles.filter((tile) => tile.key === 'ap_english')).toEqual([
      {
        key: 'ap_english',
        label: 'AP English Lang/Lit',
        assignmentTypeId: 'ap-english',
        imageId: null,
      },
    ]);
  }
});

test('locked tiles come in Brian’s order', () => {
  const tiles = resolveSiteLicenseLockedAssignmentTiles([
    ...catalog,
    { id: 'ap-english', title: 'AP English Lang/Lit', kind: null, systemKey: null },
    { id: 'ap-history', title: 'AP History Essay', kind: null, systemKey: 'ap_history_essay' },
  ]);
  expect(tiles.map((tile) => tile.label)).toEqual([
    'Short Response',
    'ACT Writing Practice',
    'AP History',
    'AP English Lang/Lit',
  ]);
});

test('free teachers may open the AP History and AP English pages', () => {
  expect(
    freeClassroomSiteLicenseLockedBrowseAllowed('FREE_CLASSROOM', {
      title: 'AP History Essay',
      kind: null,
      systemKey: 'ap_history_essay',
    })
  ).toBe(true);
  expect(
    freeClassroomSiteLicenseLockedBrowseAllowed('FREE_CLASSROOM', {
      title: 'AP English Lang/Lit',
      kind: null,
      systemKey: null,
    })
  ).toBe(true);
});
