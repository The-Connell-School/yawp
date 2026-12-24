import { beforeEach, describe, expect, mock, test } from 'bun:test';

const requireSuperAdmin = mock();
const exportOrganizationData = mock();

mock.module('~/utils/auth.server', () => ({
  requireSuperAdmin,
}));
mock.module('~/domain/organizations/data-lifecycle.server', () => ({
  exportOrganizationData,
}));

const { loader } = await import('./route');

describe('organization export route', () => {
  beforeEach(() => {
    requireSuperAdmin.mockReset();
    exportOrganizationData.mockReset();
    requireSuperAdmin.mockResolvedValue({
      id: 'super-1',
      email: 'super@example.test',
    });
    exportOrganizationData.mockResolvedValue({
      exportedAt: '2026-12-24T00:00:00.000Z',
      organization: { id: 'org-1', name: 'Target Org' },
      memberships: [],
      documents: [],
      submissions: [],
    });
  });

  test('requires super admin', async () => {
    requireSuperAdmin.mockRejectedValue(new Response(null, { status: 403 }));
    await expect(
      loader({
        request: new Request(
          'https://example.test/app/admin/organizations/org-1/export'
        ),
        params: { id: 'org-1' },
        context: {},
      } as never)
    ).rejects.toBeInstanceOf(Response);
    expect(exportOrganizationData).not.toHaveBeenCalled();
  });

  test('exports only the organization id from the route', async () => {
    const response = await loader({
      request: new Request(
        'https://example.test/app/admin/organizations/org-1/export'
      ),
      params: { id: 'org-1' },
      context: {},
    } as never);

    expect(exportOrganizationData).toHaveBeenCalledWith({
      organizationId: 'org-1',
      actor: { id: 'super-1', email: 'super@example.test' },
    });
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    const body = await response.json();
    expect(body.organization.id).toBe('org-1');
  });
});
