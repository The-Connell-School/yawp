import { beforeEach, describe, expect, mock, test } from 'bun:test';

const requireAdmin = mock();
const requireSuperAdmin = mock();
const requireMembership = mock();
const requireUserId = mock();
const deleteOrganizationData = mock();
const scheduleOrganizationDeletion = mock();
const cancelOrganizationDeletion = mock();

const prisma = {
  $transaction: mock(),
  assignmentType: { findMany: mock() },
  invitation: { findMany: mock() },
  organization: {
    count: mock(),
    delete: mock(),
    findUnique: mock(),
    update: mock(),
  },
  organizationAssignmentType: {
    createMany: mock(),
    deleteMany: mock(),
  },
  organizationDeletionSchedule: {
    findUnique: mock(),
  },
  user: { findUnique: mock() },
};

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/utils/auth.server', () => ({
  getSessionExpirationDate: () => new Date('2030-01-01T00:00:00.000Z'),
  requireAdmin,
  requireSuperAdmin,
  requireMembership,
  requireUserId,
  sessionKey: 'sessionId',
}));
mock.module('~/utils/email.server', () => ({ sendEmail: mock() }));
mock.module('~/utils/totp.server', () => ({ generateTOTP: mock() }));
mock.module('~/domain/organizations/data-lifecycle.server', () => ({
  deleteOrganizationData,
  scheduleOrganizationDeletion,
  cancelOrganizationDeletion,
}));

const { action } = await import('./route');

function post(form: URLSearchParams) {
  return new Request('https://example.test/app/admin/organizations/org-1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
}

describe('organization privacy actions', () => {
  beforeEach(() => {
    requireAdmin.mockReset();
    requireSuperAdmin.mockReset();
    requireMembership.mockReset();
    requireUserId.mockReset();
    deleteOrganizationData.mockReset();
    scheduleOrganizationDeletion.mockReset();
    cancelOrganizationDeletion.mockReset();
    prisma.organization.findUnique.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.organization.count.mockReset();

    requireAdmin.mockResolvedValue({ id: 'admin-1' });
    requireSuperAdmin.mockResolvedValue({
      id: 'super-1',
      email: 'super@example.test',
    });
    requireUserId.mockResolvedValue('admin-1');
    requireMembership.mockResolvedValue({
      organization: { id: 'admin-org' },
    });
    prisma.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      name: 'Target Org',
    });
    prisma.user.findUnique.mockResolvedValue({
      isAdmin: true,
      isSuperAdmin: true,
      email: 'super@example.test',
    });
    prisma.organization.count.mockResolvedValue(3);
    deleteOrganizationData.mockResolvedValue({ deleted: true });
    scheduleOrganizationDeletion.mockResolvedValue({ status: 'PENDING' });
    cancelOrganizationDeletion.mockResolvedValue({ status: 'CANCELLED' });
  });

  test('schedule deletion requires super admin and confirmation', async () => {
    const form = new URLSearchParams();
    form.set('intent', 'scheduleOrganizationDeletion');
    form.set('confirmation', 'Target Org');
    form.set('scheduledFor', '2027-01-15T00:00:00.000Z');

    await action({
      request: post(form),
      params: { id: 'org-1' },
      context: {},
    } as never);

    expect(requireSuperAdmin).toHaveBeenCalled();
    expect(scheduleOrganizationDeletion).toHaveBeenCalledWith({
      organizationId: 'org-1',
      actor: { id: 'super-1', email: 'super@example.test' },
      confirmation: 'Target Org',
      scheduledFor: new Date('2027-01-15T00:00:00.000Z'),
      actorMembershipOrganizationId: 'admin-org',
    });
  });

  test('non-super-admin cannot schedule deletion', async () => {
    requireSuperAdmin.mockRejectedValue(new Response(null, { status: 403 }));
    const form = new URLSearchParams();
    form.set('intent', 'scheduleOrganizationDeletion');
    form.set('confirmation', 'Target Org');
    form.set('scheduledFor', '2027-01-15T00:00:00.000Z');

    await expect(
      action({
        request: post(form),
        params: { id: 'org-1' },
        context: {},
      } as never)
    ).rejects.toBeInstanceOf(Response);
    expect(scheduleOrganizationDeletion).not.toHaveBeenCalled();
  });

  test('confirmed privacy deletion uses the route organization id', async () => {
    const form = new URLSearchParams();
    form.set('intent', 'confirmOrganizationDeletion');
    form.set('confirmation', 'Target Org');

    await action({
      request: post(form),
      params: { id: 'org-1' },
      context: {},
    } as never);

    expect(requireSuperAdmin).toHaveBeenCalled();
    expect(deleteOrganizationData).toHaveBeenCalledWith({
      organizationId: 'org-1',
      actor: { id: 'super-1', email: 'super@example.test' },
      confirmation: 'Target Org',
      actorMembershipOrganizationId: 'admin-org',
    });
  });

  test('cancel scheduled deletion requires super admin', async () => {
    const form = new URLSearchParams();
    form.set('intent', 'cancelOrganizationDeletion');

    await action({
      request: post(form),
      params: { id: 'org-1' },
      context: {},
    } as never);

    expect(cancelOrganizationDeletion).toHaveBeenCalledWith({
      organizationId: 'org-1',
      actor: { id: 'super-1', email: 'super@example.test' },
    });
  });
});
