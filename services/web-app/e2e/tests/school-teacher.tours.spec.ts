import type { Page } from '@playwright/test';
import { expect, test } from '../test-setup';
import { setFeatureFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';

/**
 * School teachers (paid plan) get the free tier's page tours and Brian's
 * welcome video with the school-teacher-tours flag (Brian, Dec 9). New
 * teachers get the pop-ups; teachers already giving assignments do not.
 * teacher.e2e teaches classes with assignments, so a new teacher is played
 * by writing the start row first.
 */
const SCHOOL_TEACHER_EMAIL = 'teacher.e2e@yawp.test';
const PASSWORD = 'teacher-e2e-password';
const ROWS = ['school-tours-start', 'welcome-video', 'auto-welcome-suppressed', 'dashboard', 'my-classes'];
const SHOTS = process.env.SCHOOL_TOURS_SHOTS;

async function withPrisma<T>(fn: (prisma: ReturnType<typeof createE2EPrismaClient>, userId: string) => Promise<T>) {
  const prisma = createE2EPrismaClient();
  try {
    const { id } = await prisma.user.findUniqueOrThrow({
      where: { email: SCHOOL_TEACHER_EMAIL },
      select: { id: true },
    });
    return await fn(prisma, id);
  } finally {
    await prisma.$disconnect();
  }
}

async function forgetTours() {
  await withPrisma((prisma, userId) =>
    prisma.userTour.deleteMany({ where: { userId, tourId: { in: ROWS } } })
  );
}

/** Mark the teacher's tours as started, as for a teacher with no assignments yet. */
async function startAsNewTeacher() {
  await withPrisma((prisma, userId) =>
    prisma.userTour.create({ data: { userId, tourId: 'school-tours-start', status: 'completed' } })
  );
}

async function tourRows() {
  return withPrisma(async (prisma, userId) =>
    (await prisma.userTour.findMany({ where: { userId }, select: { tourId: true } }))
      .map((row) => row.tourId)
      .sort()
  );
}

async function logIn(page: Page) {
  const { submitUnifiedLogin } = await import('../helpers/unified-login');
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, SCHOOL_TEACHER_EMAIL, PASSWORD);
  await page.waitForURL((url) => /^\/app\/?$/.test(url.pathname), { timeout: 15000 });
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
}

test.describe.serial('School teacher tours', () => {
  test.beforeEach(async ({ page }) => {
    await setFeatureFlag('school-teacher-tours', true);
    await forgetTours();
    await page.setViewportSize({ width: 1400, height: 900 });
  });

  test.afterAll(async () => {
    await setFeatureFlag('school-teacher-tours', false);
    await forgetTours();
  });

  test('a new school teacher gets the video once, then the dashboard welcome card', async ({ page }) => {
    await startAsNewTeacher();
    await logIn(page);
    const dialog = page.getByTestId('welcome-video-dialog');
    await expect(dialog).toBeVisible();
    await shot(page, '1-new-teacher-video');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.getByTestId('welcome-video-close').click();
    const card = page.getByTestId('guided-tour-welcome');
    await expect(card).toBeVisible();
    await expect(card).toContainText('your classes, your assignments, and your grading');
    await shot(page, '2-new-teacher-dashboard-card');
  });

  test('school copy says nothing about a free classroom', async ({ page }) => {
    await startAsNewTeacher();
    await logIn(page);
    await page.getByTestId('welcome-video-close').click();
    await page.goto('/app/my-classes');
    const card = page.getByTestId('guided-tour-welcome');
    await expect(card).toContainText('Every class you teach lives here.');
    await expect(card).not.toContainText('free classroom');
  });

  test('a teacher already giving assignments gets nothing on its own, but can still use Help and Tour this page', async ({ page }) => {
    await logIn(page);
    await expect(page.getByTestId('app-nav-need-help')).toBeVisible();
    await expect(page.getByTestId('welcome-video-dialog')).toHaveCount(0);
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    expect(await tourRows()).toEqual(
      expect.arrayContaining(['auto-welcome-suppressed', 'school-tours-start', 'welcome-video'])
    );

    await page.getByRole('button', { name: 'Help' }).click();
    await expect(page.getByTestId('app-nav-welcome-video')).toHaveText('Welcome message from Brian Connell');
    await shot(page, '3-existing-teacher-help');
    await page.keyboard.press('Escape');

    await page.goto('/app/my-classes');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.getByRole('button', { name: 'Tour this page' }).click();
    await expect(page.getByRole('button', { name: 'Close tour' })).toBeVisible();
  });

  test('with the flag off nothing changes for school teachers', async ({ page }) => {
    await setFeatureFlag('school-teacher-tours', false);
    await logIn(page);
    await expect(page.getByTestId('app-nav-need-help')).toBeVisible();
    await expect(page.getByTestId('welcome-video-dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tour this page' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Help' }).click();
    await expect(page.getByTestId('app-nav-welcome-video')).toHaveCount(0);
    expect(await tourRows()).not.toContain('school-tours-start');
  });
});
