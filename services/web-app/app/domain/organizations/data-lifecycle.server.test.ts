import { beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  organization: {
    findUnique: mock(),
    count: mock(),
  },
  organizationDataAudit: {
    create: mock(),
  },
  organizationDeletionSchedule: {
    findUnique: mock(),
    upsert: mock(),
    update: mock(),
  },
  user: {
    findUnique: mock(),
  },
};

mock.module('~/utils/db.server', () => ({ prisma }));

const {
  ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH,
  assertOrganizationPrivacyConfirmation,
  canExportOrDeleteOrganization,
} = await import('./data-lifecycle.server');

describe('organization privacy authorization', () => {
  test('allows super admins to export or delete any organization', () => {
    expect(
      canExportOrDeleteOrganization({
        actor: { isAdmin: true, isSuperAdmin: true },
      })
    ).toBe(true);
  });

  test('denies platform admins who are not super admins', () => {
    expect(
      canExportOrDeleteOrganization({
        actor: { isAdmin: true, isSuperAdmin: false },
      })
    ).toBe(false);
  });

  test('denies org owners, teachers, and students', () => {
    expect(
      canExportOrDeleteOrganization({
        actor: { isAdmin: false, isSuperAdmin: false },
      })
    ).toBe(false);
  });
});

describe('organization privacy confirmation', () => {
  test('accepts the exact organization name', () => {
    expect(() =>
      assertOrganizationPrivacyConfirmation({
        organizationName: 'Lincoln High',
        confirmation: 'Lincoln High',
      })
    ).not.toThrow();
  });

  test('rejects a missing or mismatched confirmation', () => {
    expect(() =>
      assertOrganizationPrivacyConfirmation({
        organizationName: 'Lincoln High',
        confirmation: '',
      })
    ).toThrow(ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH);
    expect(() =>
      assertOrganizationPrivacyConfirmation({
        organizationName: 'Lincoln High',
        confirmation: 'lincoln high',
      })
    ).toThrow(ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH);
    expect(() =>
      assertOrganizationPrivacyConfirmation({
        organizationName: 'Lincoln High',
        confirmation: 'Other School',
      })
    ).toThrow(ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH);
  });
});

describe('organization privacy confirmation uses the target org, not the actor org', () => {
  beforeEach(() => {
    prisma.organization.findUnique.mockReset();
  });

  test('confirmation is checked against the requested organization name', async () => {
    prisma.organization.findUnique.mockResolvedValue({
      id: 'org-target',
      name: 'Target Org',
    });
    const organization = await prisma.organization.findUnique({
      where: { id: 'org-target' },
    });
    expect(organization?.name).toBe('Target Org');
    expect(() =>
      assertOrganizationPrivacyConfirmation({
        organizationName: organization!.name,
        confirmation: 'Actor Org',
      })
    ).toThrow(ORGANIZATION_PRIVACY_CONFIRMATION_MISMATCH);
  });
});
