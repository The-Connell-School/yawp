import { beforeEach, expect, mock, test } from 'bun:test';

const findUnique = mock();
const createMany = mock();
const getLockedPreviewApplication = mock();
const isFreeTierEnabled = mock();
const isFeatureFlagEnabled = mock();

mock.module('~/utils/db.server', () => ({ prisma: { userTour: { findUnique, createMany } } }));
mock.module('~/domain/free-tier/locked-preview.server', () => ({ getLockedPreviewApplication }));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFreeTierEnabled,
  isFeatureFlagEnabled,
}));

const { loadWelcomeVideo, recordWelcomeVideoSeen } = await import('./welcome-video.server');

const freeTeacher = { role: 'TEACHER', organization: { id: 'free-org', plan: 'FREE_CLASSROOM' } };

beforeEach(() => {
  for (const fn of [findUnique, createMany, getLockedPreviewApplication, isFreeTierEnabled, isFeatureFlagEnabled])
    fn.mockReset();
  findUnique.mockResolvedValue(null);
  getLockedPreviewApplication.mockResolvedValue(null);
  isFreeTierEnabled.mockResolvedValue(true);
  isFeatureFlagEnabled.mockResolvedValue(true);
});

test('opens on its own for a free classroom teacher who has not seen it', async () => {
  expect(
    await loadWelcomeVideo({ userId: 'u', membership: freeTeacher, checkWaiting: false })
  ).toEqual({ autoOpen: true });
  expect(findUnique).toHaveBeenCalledWith({
    where: { userId_tourId: { userId: 'u', tourId: 'welcome-video' } },
    select: { status: true },
  });
});

test('stays in the menu, without opening, once it has opened', async () => {
  findUnique.mockResolvedValue({ status: 'completed' });
  expect(
    await loadWelcomeVideo({ userId: 'u', membership: freeTeacher, checkWaiting: false })
  ).toEqual({ autoOpen: false });
});

test('a teacher waiting for approval gets it too', async () => {
  getLockedPreviewApplication.mockResolvedValue({ status: 'MANUAL_REVIEW', organizationId: 'preview-org' });
  expect(
    await loadWelcomeVideo({
      userId: 'u',
      membership: { role: 'TEACHER', organization: { id: 'default-org', plan: 'SCHOOL' } },
      checkWaiting: true,
    })
  ).toEqual({ autoOpen: true });
  expect(isFeatureFlagEnabled).toHaveBeenCalledWith('free-tier-welcome-video', 'preview-org');
});

test('nobody gets it with the flag or the free tier off', async () => {
  isFeatureFlagEnabled.mockResolvedValue(false);
  expect(await loadWelcomeVideo({ userId: 'u', membership: freeTeacher, checkWaiting: false })).toBeNull();
  isFeatureFlagEnabled.mockResolvedValue(true);
  isFreeTierEnabled.mockResolvedValue(false);
  expect(await loadWelcomeVideo({ userId: 'u', membership: freeTeacher, checkWaiting: false })).toBeNull();
  expect(findUnique).not.toHaveBeenCalled();
});

test('paid teachers, students and admins never get it, and cost no flag read', async () => {
  for (const membership of [
    { ...freeTeacher, organization: { id: 'paid', plan: 'SCHOOL' } },
    { ...freeTeacher, role: 'STUDENT' },
    { ...freeTeacher, role: 'ADMIN' },
  ]) {
    expect(await loadWelcomeVideo({ userId: 'u', membership, checkWaiting: false })).toBeNull();
  }
  expect(isFeatureFlagEnabled).not.toHaveBeenCalled();
  expect(findUnique).not.toHaveBeenCalled();
});

test('a free tier application that is not waiting does not count', async () => {
  getLockedPreviewApplication.mockResolvedValue({ status: 'APPROVED', organizationId: 'x' });
  expect(
    await loadWelcomeVideo({
      userId: 'u',
      membership: { role: 'TEACHER', organization: { id: 'paid', plan: 'SCHOOL' } },
      checkWaiting: true,
    })
  ).toBeNull();
});

test('recording is idempotent', async () => {
  await recordWelcomeVideoSeen('u');
  expect(createMany).toHaveBeenCalledWith({
    data: [{ userId: 'u', tourId: 'welcome-video', status: 'completed' }],
    skipDuplicates: true,
  });
});
