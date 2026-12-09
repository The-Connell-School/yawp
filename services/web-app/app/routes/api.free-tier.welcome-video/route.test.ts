import { beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  userTour: { findUnique: mock(), createMany: mock() },
};
const getLockedPreviewApplication = mock();
const requireUserId = mock();
const requireMembership = mock();
const isFreeTierEnabled = mock();
const isFeatureFlagEnabled = mock();

mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/domain/free-tier/locked-preview.server', () => ({ getLockedPreviewApplication }));
mock.module('~/cookies/membership-id.server', () => ({ getMembershipId: async () => 'membership-1' }));
mock.module('~/utils/auth.server', () => ({ requireUserId, requireMembership }));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFreeTierEnabled,
  isFeatureFlagEnabled,
}));

const { action } = await import('./route');

function post(method = 'POST') {
  return action({
    request: new Request('https://example.com/api/free-tier/welcome-video', {
      method,
      ...(method === 'POST' ? { body: new FormData() } : {}),
    }),
    params: {},
  } as any) as Promise<Response>;
}

const freeTeacher = {
  role: 'TEACHER',
  organization: { id: 'free-org', plan: 'FREE_CLASSROOM' },
};

describe('api.free-tier.welcome-video', () => {
  beforeEach(() => {
    for (const fn of [
      prisma.userTour.findUnique,
      prisma.userTour.createMany,
      getLockedPreviewApplication,
      requireUserId,
      requireMembership,
      isFreeTierEnabled,
      isFeatureFlagEnabled,
    ])
      fn.mockReset();
    requireUserId.mockResolvedValue('user-1');
    requireMembership.mockResolvedValue(freeTeacher);
    getLockedPreviewApplication.mockResolvedValue(null);
    isFreeTierEnabled.mockResolvedValue(true);
    isFeatureFlagEnabled.mockResolvedValue(true);
    prisma.userTour.createMany.mockResolvedValue({ count: 1 });
  });

  test('records that a free classroom teacher has seen the video, once', async () => {
    const response = await post();
    expect(response.status).toBe(200);
    expect(prisma.userTour.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'user-1', tourId: 'welcome-video', status: 'completed' }],
      skipDuplicates: true,
    });
    expect(isFeatureFlagEnabled).toHaveBeenCalledWith('free-tier-welcome-video', 'free-org');
  });

  test('a teacher waiting for approval can record it too', async () => {
    getLockedPreviewApplication.mockResolvedValue({
      status: 'SENT',
      organizationId: 'preview-org',
    });
    requireMembership.mockRejectedValue(new Response('no membership', { status: 302 }));
    const response = await post();
    expect(response.status).toBe(200);
    expect(prisma.userTour.createMany).toHaveBeenCalled();
    expect(isFeatureFlagEnabled).toHaveBeenCalledWith('free-tier-welcome-video', 'preview-org');
  });

  test('is not found when the flag is off', async () => {
    isFeatureFlagEnabled.mockResolvedValue(false);
    expect((await post()).status).toBe(404);
    expect(prisma.userTour.createMany).not.toHaveBeenCalled();
  });

  test('is not found when the free tier is off', async () => {
    isFreeTierEnabled.mockResolvedValue(false);
    expect((await post()).status).toBe(404);
    expect(prisma.userTour.createMany).not.toHaveBeenCalled();
  });

  test('is not found for paid teachers without the school flag, and students', async () => {
    isFeatureFlagEnabled.mockImplementation(
      async (key: string) => key !== 'school-teacher-tours'
    );
    for (const membership of [
      { ...freeTeacher, organization: { id: 'paid', plan: 'SCHOOL' } },
      { ...freeTeacher, role: 'STUDENT' },
      { ...freeTeacher, role: 'ADMIN' },
    ]) {
      requireMembership.mockResolvedValue(membership);
      expect((await post()).status).toBe(404);
    }
    expect(prisma.userTour.createMany).not.toHaveBeenCalled();
  });

  test('only POST', async () => {
    expect((await post('GET')).status).toBe(405);
    expect(prisma.userTour.createMany).not.toHaveBeenCalled();
  });

  test('read-only impersonation is refused before any write', async () => {
    requireUserId.mockImplementation(() => {
      throw new Response('Read-only impersonation active', { status: 403 });
    });
    await expect(post()).rejects.toBeInstanceOf(Response);
    expect(prisma.userTour.createMany).not.toHaveBeenCalled();
  });
});
