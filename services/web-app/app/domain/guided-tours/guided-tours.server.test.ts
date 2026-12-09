import { createHash } from 'node:crypto';
import { beforeEach, expect, mock, test } from 'bun:test';
const findMany = mock();
const findUnique = mock();
const findApplication = mock();
const createMany = mock();
const findClassAssignment = mock();
let readOnly = false;
mock.module('~/cookie-session-storages/authentication.server', () => ({ authSessionStorage: { getSession: async () => ({ get: (key: string) => key === 'sessionId' ? 'session-one' : key === 'impersonationMode' && readOnly ? 'read-only' : undefined }) } }));
const request = new Request('http://localhost/app');
const isFreeTierEnabled = mock();
const isFeatureFlagEnabled = mock();
mock.module('~/utils/db.server', () => ({
  prisma: {
    userTour: { findMany, findUnique, createMany },
    freeTierApplication: { findFirst: findApplication },
    classAssignment: { findFirst: findClassAssignment },
  },
}));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({ isFreeTierEnabled, isFeatureFlagEnabled }));
const { loadGuidedTours, loadWaitingPreviewTours } = await import('./guided-tours.server');
const teacher = { role: 'TEACHER', organization: { id: 'free', plan: 'FREE_CLASSROOM' } };
beforeEach(() => {
  readOnly = false;
  for (const fn of [findMany, findUnique, findApplication, createMany, findClassAssignment, isFreeTierEnabled, isFeatureFlagEnabled])
    fn.mockReset();
  findUnique.mockResolvedValue(null);
  findApplication.mockResolvedValue(null);
  findClassAssignment.mockResolvedValue(null);
  findMany.mockImplementation(async ({ where }: { where: { status: string } }) => {
    if (where.status === 'completed') {
      return [{ tourId: 'dashboard' }, { tourId: 'unknown' }];
    }
    if (where.status === 'dismissed') return [];
    return [];
  });
  isFreeTierEnabled.mockResolvedValue(true);
  isFeatureFlagEnabled.mockResolvedValue(true);
});
test('both flags must be enabled before any progress read', async () => {
  isFeatureFlagEnabled.mockResolvedValue(false);
  expect(await loadGuidedTours('u', teacher, request)).toBeNull();
  expect(findMany).not.toHaveBeenCalled();
  isFeatureFlagEnabled.mockResolvedValue(true);
  isFreeTierEnabled.mockResolvedValue(false);
  expect(await loadGuidedTours('u', teacher, request)).toBeNull();
  expect(findMany).not.toHaveBeenCalled();
});
test('ineligible memberships never read progress', async () => {
  for (const member of [
    { ...teacher, role: 'ADMIN' },
    { ...teacher, role: 'STUDENT', organization: { id: 'paid', plan: 'SCHOOL' } },
  ]) {
    expect(await loadGuidedTours('u', member, request)).toBeNull();
  }
  expect(findMany).not.toHaveBeenCalled();
  expect(isFeatureFlagEnabled).not.toHaveBeenCalled();
});
test('a free classroom student gets the student tour audience', async () => {
  const loaded = await loadGuidedTours(
    'u',
    { ...teacher, role: 'STUDENT' },
    request
  );
  expect(loaded?.audience).toBe('student');
  expect(loaded?.waitingForApproval).toBe(false);
});
test('targets the current organization and reads only the current user completed tours', async () => {
  findMany.mockImplementation(async ({ where }: { where: { status: string } }) => {
    if (where.status === 'completed') return [{ tourId: 'dashboard' }];
    if (where.status === 'dismissed') return [{ tourId: 'my-classes' }];
    return [];
  });
  expect(await loadGuidedTours('u', teacher, request)).toEqual({
    finishedTourIds: ['dashboard'],
    dismissedTourIds: ['my-classes'],
    autoWelcomeSuppressed: false,
    storageScope: createHash('sha256').update('u:session-one').digest('hex'),
    audience: 'teacher',
    waitingForApproval: false,
  });
  expect(isFeatureFlagEnabled).toHaveBeenCalledWith('guided-tours', 'free');
  expect(findMany).toHaveBeenCalledWith({ where: { userId: 'u', status: 'completed' }, select: { tourId: true } });
  expect(findMany).toHaveBeenCalledWith({ where: { userId: 'u', status: 'dismissed' }, select: { tourId: true } });
});

test('a teacher whose administrator has not approved yet is marked as waiting', async () => {
  for (const status of ['SENT', 'MANUAL_REVIEW']) {
    findApplication.mockResolvedValue({ status });
    expect((await loadGuidedTours('u', teacher, request))?.waitingForApproval).toBe(true);
  }
  for (const status of ['APPROVED', 'REJECTED']) {
    findApplication.mockResolvedValue({ status });
    expect((await loadGuidedTours('u', teacher, request))?.waitingForApproval).toBe(false);
  }
  expect(findApplication).toHaveBeenCalledWith({ where: { userId: 'u' }, select: { status: true } });
});
test('ineligible teachers never read their application', async () => {
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key !== 'school-teacher-tours');
  await loadGuidedTours('u', { ...teacher, organization: { id: 'paid', plan: 'SCHOOL' } }, request);
  expect(findApplication).not.toHaveBeenCalled();
});

test('waiting preview reads no progress with either flag off or during class preparation', async () => {
  const app = { status: 'SENT', organizationId: null };
  isFeatureFlagEnabled.mockResolvedValue(false);
  expect(await loadWaitingPreviewTours('u', app, request)).toBeNull();
  isFeatureFlagEnabled.mockResolvedValue(true);
  isFreeTierEnabled.mockResolvedValue(false);
  expect(await loadWaitingPreviewTours('u', app, request)).toBeNull();
  isFreeTierEnabled.mockResolvedValue(true);
  expect(await loadWaitingPreviewTours('u', { ...app, status: 'ACCOUNT_CREATED' }, request)).toBeNull();
  expect(findMany).not.toHaveBeenCalled();
});
test('waiting progress is scoped to the user and preview, without a membership', async () => {
  findMany.mockResolvedValue([{ tourId: 'dashboard' }, { tourId: 'waiting-preview' }]);
  expect(await loadWaitingPreviewTours('u', { status: 'MANUAL_REVIEW', organizationId: 'free' }, request))
    .toEqual({ finishedTourIds: ['waiting-preview'], storageScope: createHash('sha256').update('u:session-one').digest('hex') });
  expect(isFeatureFlagEnabled).toHaveBeenCalledWith('guided-tours', 'free');
});


test('read-only waiting sessions do not read progress or expose controls', async () => {
  readOnly = true;
  expect(await loadWaitingPreviewTours('u', { status: 'SENT', organizationId: null }, request)).toBeNull();
  expect(findMany).not.toHaveBeenCalled();
});

const schoolTeacher = { role: 'TEACHER', organization: { id: 'school', plan: 'SCHOOL' } };

test('a school teacher needs the school teacher tours flag', async () => {
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key !== 'school-teacher-tours');
  expect(await loadGuidedTours('u', schoolTeacher, request)).toBeNull();
  expect(findMany).not.toHaveBeenCalled();
  expect(createMany).not.toHaveBeenCalled();
  expect(isFeatureFlagEnabled).toHaveBeenCalledWith('school-teacher-tours', 'school');
});

test('a school teacher gets tours with the free tier off, as a school teacher', async () => {
  isFreeTierEnabled.mockResolvedValue(false);
  isFeatureFlagEnabled.mockImplementation(async (key: string) => key === 'school-teacher-tours');
  const loaded = await loadGuidedTours('u', schoolTeacher, request);
  expect(loaded?.audience).toBe('school-teacher');
  expect(loaded?.waitingForApproval).toBe(false);
});

test('a school membership waiting on a free classroom keeps the waiting tour only', async () => {
  findApplication.mockResolvedValue({ status: 'SENT' });
  expect(await loadGuidedTours('u', schoolTeacher, request)).toBeNull();
  expect(createMany).not.toHaveBeenCalled();
});

test('a new school teacher gets welcome cards on their own', async () => {
  await loadGuidedTours('u', schoolTeacher, request);
  expect(createMany).toHaveBeenCalledWith({
    data: [{ userId: 'u', tourId: 'school-tours-start', status: 'completed' }],
    skipDuplicates: true,
  });
});

test('a school teacher who has already given an assignment is not interrupted', async () => {
  findClassAssignment.mockResolvedValue({ id: 'ca1' });
  await loadGuidedTours('u', schoolTeacher, request);
  expect(findClassAssignment).toHaveBeenCalledWith({
    where: { class: { teachers: { some: { userId: 'u' } } } },
    select: { id: true },
  });
  expect(createMany).toHaveBeenCalledWith({
    data: [
      { userId: 'u', tourId: 'school-tours-start', status: 'completed' },
      { userId: 'u', tourId: 'auto-welcome-suppressed', status: 'completed' },
      { userId: 'u', tourId: 'welcome-video', status: 'completed' },
    ],
    skipDuplicates: true,
  });
});

test('the new-or-existing check runs once per teacher', async () => {
  findUnique.mockImplementation(async ({ where }: { where: { userId_tourId: { tourId: string } } }) =>
    where.userId_tourId.tourId === 'school-tours-start' ? { status: 'completed' } : null
  );
  await loadGuidedTours('u', schoolTeacher, request);
  expect(findClassAssignment).not.toHaveBeenCalled();
  expect(createMany).not.toHaveBeenCalled();
});

test('free classroom teachers never get the school start check', async () => {
  await loadGuidedTours('u', teacher, request);
  expect(createMany).not.toHaveBeenCalled();
  expect(findClassAssignment).not.toHaveBeenCalled();
});
