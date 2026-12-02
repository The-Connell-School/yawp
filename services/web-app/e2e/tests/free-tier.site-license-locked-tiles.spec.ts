import { test, expect, type Page } from '@playwright/test';
import { createE2EPrismaClient } from '../prisma-client';
import { submitUnifiedLogin } from '../helpers/unified-login';

const db = createE2EPrismaClient();
const org = 'preview-free-classroom';

async function flag(name: string, value: unknown) {
  await db.setting.upsert({
    where: { name: `feature_flag.${name}` },
    create: { name: `feature_flag.${name}`, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
}

async function loginFreeTeacher(page: Page) {
  await page.context().clearCookies();
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, 'dev.teacher.free@yawp.local', 'yawp-dev');
  await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === '/app');
}

async function loginSchoolTeacher(page: Page) {
  await page.context().clearCookies();
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, 'dev.teacher@yawp.local', 'yawp-dev');
  await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === '/app');
}

test.beforeEach(async () => {
  await db.freeTierApplication.updateMany({
    where: { organizationId: org },
    data: { status: 'APPROVED' },
  });
});

test.afterAll(async () => {
  await flag('free_tier', false);
  await db.$disconnect();
});

test('free-tier flag on shows only the free tiles, with no locked tiles on the dashboard or in the picker', async ({
  page,
}) => {
  await flag('free_tier', true);
  await flag('free-tier-inapp-v2', true);
  await flag('free-tier-onboarding-v2', { mode: 'targeted', orgIds: [org] });
  await loginFreeTeacher(page);
  await page.goto('/app');
  const tiles = page.getByTestId('teacher-assignments-grid');
  await expect(tiles.getByTestId('dashboard-assignment-tile')).toHaveCount(7);
  await expect(tiles.getByTestId('site-license-locked-assignment-tile')).toHaveCount(
    0
  );
  await expect(tiles).not.toContainText('Available with a site license.');
  const { FREE_CLASSROOM_BUNDLE_TILE_LABELS } = await import(
    '../../app/domain/free-tier/inapp-usage'
  );
  const tileNames = await tiles
    .getByTestId('assignment-type-tile-name')
    .allTextContents();
  expect(tileNames).toEqual([...FREE_CLASSROOM_BUNDLE_TILE_LABELS]);
  // Grayed-out site-license tiles are hidden for now (Brian, Dec 2).
  await page.getByRole('button', { name: 'New assignment' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await expect(page.getByTestId('site-license-locked-assignment-tile')).toHaveCount(
    0
  );
  await expect(page.getByTestId('site-license-lock-button')).toHaveCount(0);
});

test('free-tier flag off keeps the licensed teacher dashboard unchanged', async ({
  page,
}) => {
  await flag('free_tier', false);
  await flag('free-tier-inapp-v2', false);
  await loginSchoolTeacher(page);
  await page.goto('/app');
  await expect(page.getByTestId('teacher-assignments-grid')).toBeVisible();
  await expect(page.getByTestId('site-license-locked-assignment-tile')).toHaveCount(
    0
  );
});
