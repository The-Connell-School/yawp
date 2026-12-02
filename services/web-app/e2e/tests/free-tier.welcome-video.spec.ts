import type { Page } from '@playwright/test';
import { expect, test } from '../test-setup';
import { setFeatureFlag, setFreeTierFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';

const FREE_TEACHER_EMAIL =
  process.env.E2E_FREE_CLASSROOM_TEACHER_EMAIL ?? 'dev.teacher.free@yawp.local';
const FREE_TEACHER_PASSWORD = 'yawp-dev';
const SHOTS = process.env.WELCOME_VIDEO_SHOTS;

async function freeTeacherId() {
  const prisma = createE2EPrismaClient();
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: FREE_TEACHER_EMAIL },
      select: { id: true },
    });
    return user.id;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * seed-e2e marks the welcome video and every tour seen for the free teacher.
 * Forget the video (and, when asked, the dashboard tour) for these tests.
 */
async function forget(tourIds: string[]) {
  const prisma = createE2EPrismaClient();
  try {
    await prisma.userTour.deleteMany({
      where: { userId: await freeTeacherId(), tourId: { in: tourIds } },
    });
  } finally {
    await prisma.$disconnect();
  }
}

/** Put back what seed-e2e had, so later specs never meet either. */
async function markSeen(tourIds: string[]) {
  const prisma = createE2EPrismaClient();
  try {
    const userId = await freeTeacherId();
    for (const tourId of tourIds) {
      await prisma.userTour.upsert({
        where: { userId_tourId: { userId, tourId } },
        create: { userId, tourId, status: 'completed' },
        update: { status: 'completed' },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function welcomeVideoSeen() {
  const prisma = createE2EPrismaClient();
  try {
    const row = await prisma.userTour.findUnique({
      where: {
        userId_tourId: { userId: await freeTeacherId(), tourId: 'welcome-video' },
      },
      select: { status: true },
    });
    return row != null;
  } finally {
    await prisma.$disconnect();
  }
}

async function logInAsFreeTeacher(page: Page) {
  const { submitUnifiedLogin } = await import('../helpers/unified-login');
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, FREE_TEACHER_EMAIL, FREE_TEACHER_PASSWORD);
  // Log in lands on the dashboard. Stay on that page load: the video opens
  // on it and is recorded as seen, so a second visit would not open it.
  await page.waitForURL((url) => /^\/app\/?$/.test(url.pathname), {
    timeout: 15000,
  });
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
}

test.describe.serial('Free tier welcome video', () => {
  test.beforeEach(async () => {
    await setFreeTierFlag(true);
    await setFeatureFlag('free-tier-welcome-video', true);
    await forget(['welcome-video']);
  });

  test.afterAll(async () => {
    await setFeatureFlag('free-tier-welcome-video', false);
    await setFeatureFlag('guided-tours', false);
    await markSeen(['welcome-video', 'dashboard', 'auto-welcome-suppressed']);
  });

  test('opens once, ready to play, and stays in Help', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await logInAsFreeTeacher(page);

    const dialog = page.getByTestId('welcome-video-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'A welcome from Brian' })).toBeVisible();
    // Ready to play: nothing starts on its own.
    const video = dialog.getByTestId('welcome-video');
    await expect(video).toHaveAttribute('poster', '/welcome-video/brian-connell-welcome.jpg');
    expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
    await expect(video.locator('track[kind="captions"]')).toHaveAttribute(
      'src',
      '/welcome-video/brian-connell-welcome.vtt'
    );
    await expect(dialog.getByTestId('welcome-video-play')).toBeVisible();
    await shot(page, '1-welcome-video-pop-up');
    await expect.poll(welcomeVideoSeen).toBe(true);

    await dialog.getByTestId('welcome-video-close').click();
    await expect(dialog).toHaveCount(0);

    // Not on its own again, on another page or after a reload.
    await page.goto('/app/my-classes');
    await page.reload();
    await expect(page.getByTestId('welcome-video-dialog')).toHaveCount(0);

    // Help replays it.
    await page.getByRole('button', { name: 'Help' }).click();
    const item = page.getByTestId('app-nav-welcome-video');
    await expect(item).toHaveText('Welcome message from Brian Connell');
    await shot(page, '2-help-menu');
    await item.click();
    await expect(page.getByTestId('welcome-video-dialog')).toBeVisible();
  });

  test('comes before the dashboard tour, which follows once it is closed', async ({ page }) => {
    await setFeatureFlag('guided-tours', true);
    // The seed also turns off automatic tour cards; let this one greet.
    await forget(['welcome-video', 'dashboard', 'auto-welcome-suppressed']);
    await page.setViewportSize({ width: 1280, height: 860 });
    await logInAsFreeTeacher(page);

    await expect(page.getByTestId('welcome-video-dialog')).toBeVisible();
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.getByTestId('welcome-video-close').click();
    await expect(page.getByTestId('guided-tour-welcome')).toBeVisible();
  });

  test('on a phone it fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logInAsFreeTeacher(page);
    const dialog = page.getByTestId('welcome-video-dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(390);
    await expect(dialog.getByTestId('welcome-video-close')).toBeInViewport();
    await shot(page, '3-phone');
  });

  test('nothing opens and Help has no video while the flag is off', async ({ page }) => {
    await setFeatureFlag('free-tier-welcome-video', false);
    await page.setViewportSize({ width: 1280, height: 860 });
    await logInAsFreeTeacher(page);
    await expect(page.getByTestId('app-nav-need-help')).toBeVisible();
    await expect(page.getByTestId('welcome-video-dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Help' }).click();
    await expect(page.getByTestId('app-nav-need-help-menu')).toBeVisible();
    await expect(page.getByTestId('app-nav-welcome-video')).toHaveCount(0);
    expect(await welcomeVideoSeen()).toBe(false);
  });
});
