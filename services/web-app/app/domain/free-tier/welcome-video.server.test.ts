import { beforeEach, expect, mock, test } from 'bun:test';

const findUnique = mock();
const createMany = mock();
const findClassAssignment = mock();
const getLockedPreviewApplication = mock();
const isFreeTierEnabled = mock();
const isFeatureFlagEnabled = mock();

mock.module('~/utils/db.server', () => ({ prisma: { userTour: { findUnique, createMany }, classAssignment: { findFirst: findClassAssignment } } }));
mock.module('~/domain/free-tier/locked-preview.server', () => ({ getLockedPreviewApplication }));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFreeTierEnabled,
  isFeatureFlagEnabled,
}));

const { loadWelcomeVideo, recordWelcomeVideoSeen } = await import('./welcome-video.server');

const freeTeacher = { role: 'TEACHER', organization: { id: 'free-org', plan: 'FREE_CLASSROOM' } };

beforeEach(() => {
  for (const fn of [findUnique, createMany, findClassAssignment, getLockedPreviewApplication, isFreeTierEnabled, isFeatureFlagEnabled])
    fn.mockReset();
  findUnique.mockResolvedValue(null);
  getLockedPreviewApplication.mockResolvedValue(null);
  findClassAssignment.mockResolvedValue(null);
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

test('without the school flag, school teachers, students and admins never get it', async () => {
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key !== 'school-teacher-tours');
  for (const membership of [
    { ...freeTeacher, organization: { id: 'paid', plan: 'SCHOOL' } },
    { ...freeTeacher, role: 'STUDENT' },
    { ...freeTeacher, role: 'ADMIN' },
    { ...freeTeacher, role: 'STUDENT', organization: { id: 'paid', plan: 'SCHOOL' } },
  ]) {
    expect(await loadWelcomeVideo({ userId: 'u', membership, checkWaiting: false })).toBeNull();
  }
  expect(findUnique).not.toHaveBeenCalled();
});

const schoolTeacher = { role: 'TEACHER', organization: { id: 'school', plan: 'SCHOOL' } };

test('a new school teacher gets it once with the school flag on, free tier or not', async () => {
  isFreeTierEnabled.mockResolvedValue(false);
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key === 'school-teacher-tours');
  expect(
    await loadWelcomeVideo({ userId: 'u', membership: schoolTeacher, checkWaiting: false })
  ).toEqual({ autoOpen: true });
  expect(isFeatureFlagEnabled).toHaveBeenCalledWith('school-teacher-tours', 'school');
  expect(getLockedPreviewApplication).not.toHaveBeenCalled();
});

test('a school teacher already giving assignments keeps it in Help only', async () => {
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key === 'school-teacher-tours');
  findClassAssignment.mockResolvedValue({ id: 'ca1' });
  // The start check writes the seen row; the next read finds it.
  let seen = false;
  createMany.mockImplementation(async () => { seen = true; });
  findUnique.mockImplementation(async ({ where }: { where: { userId_tourId: { tourId: string } } }) =>
    where.userId_tourId.tourId === 'welcome-video' && seen ? { status: 'completed' } : null
  );
  expect(
    await loadWelcomeVideo({ userId: 'u', membership: schoolTeacher, checkWaiting: false })
  ).toEqual({ autoOpen: false });
});

test('a free tier application that is not waiting does not count', async () => {
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key !== 'school-teacher-tours');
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

test('a school membership waiting on a free classroom keeps the free tier rules', async () => {
  getLockedPreviewApplication.mockResolvedValue({ status: 'SENT', organizationId: 'preview-org' });
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key === 'school-teacher-tours');
  expect(
    await loadWelcomeVideo({
      userId: 'u',
      membership: { role: 'TEACHER', organization: { id: 'school', plan: 'SCHOOL' } },
      checkWaiting: true,
    })
  ).toBeNull();
  expect(createMany).not.toHaveBeenCalled();
});
