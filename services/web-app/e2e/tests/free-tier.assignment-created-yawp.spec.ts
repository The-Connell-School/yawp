import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createE2EPrismaClient } from '../prisma-client';
import { submitUnifiedLogin } from '../helpers/unified-login';

/**
 * Brian (Nov 30): the Yawp! celebration (confetti, the logo rising, and his
 * "Yaaawp!") plays every time a free-tier teacher creates an assignment, not
 * only the first one. Paid teachers don't get it.
 */
const db = createE2EPrismaClient();
const orgId = 'preview-free-classroom';
const evidence = process.env.FREE_BUNDLE_SHOTS;
let klass: { id: string };
let prewriting: { id: string };
let originalUsage: {
  organizationId: string;
  kind: string;
  lifetimeCreatedCount: number;
}[] = [];
const createdTitles: string[] = [];

async function login(page: Page, email: string) {
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, email, 'yawp-dev');
  await page.waitForURL('**/app**');
}

async function capture(page: Page, name: string) {
  if (!evidence) return;
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, `${name}.png`) });
}

/** Counts each `new Audio(src).play()` the page starts. */
async function listenForYawp(page: Page) {
  await page.addInitScript(() => {
    const played: string[] = [];
    (window as unknown as { __yawpPlayed: string[] }).__yawpPlayed = played;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      played.push(this.src);
      return Promise.resolve();
    };
  });
}

async function yawpsPlayed(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __yawpPlayed?: string[] }).__yawpPlayed ?? []
  );
}

async function expectCelebration(page: Page, shot: string) {
  const celebration = page.getByTestId('assignment-created-yawp');
  await expect(celebration).toHaveCount(1, { timeout: 15_000 });
  await expect(celebration.getByTestId('celebration-logo')).toBeVisible();
  await expect(celebration.getByTestId('celebration-confetti')).toBeVisible();
  await page.waitForTimeout(700);
  await capture(page, shot);
  // Gone on its own in about three seconds; it never takes a click.
  await expect(celebration).toHaveCount(0, { timeout: 6_000 });
  expect(
    (await yawpsPlayed(page)).some((src) => src.endsWith('/lesson-planner/sounds/yaaawp.mp3'))
  ).toBe(true);
}

test.beforeAll(async () => {
  klass = await db.class.findFirstOrThrow({
    where: { school: { organizationId: orgId } },
    select: { id: true },
  });
  prewriting = await db.assignmentType.findUniqueOrThrow({
    where: { kind: 'prewriting' },
    select: { id: true },
  });
  originalUsage = await db.freeClassroomAssignmentKindUsage.findMany({
    where: { organizationId: orgId },
  });
});

test.afterAll(async () => {
  try {
    await db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { title: { in: createdTitles } } });
      await tx.freeClassroomAssignmentKindUsage.deleteMany({
        where: { organizationId: orgId },
      });
      await tx.freeClassroomAssignmentKindUsage.createMany({ data: originalUsage });
    });
  } finally {
    await db.$disconnect();
  }
});

test.describe.serial('Yawp! celebration on assignment create', () => {
  test('free-tier teacher: creating from an assignment type page celebrates', async ({ page }) => {
    await listenForYawp(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await login(page, 'dev.teacher.free@yawp.local');
    await page.goto(`/app/assignment-types/${prewriting.id}`);
    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Assignment' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    const title = `Yawp celebration sheet ${Date.now()}`;
    createdTitles.push(title);
    await sheet.getByLabel(/Free Classroom/).check();
    await sheet.getByLabel(/^Title/).fill(title);
    await sheet
      .getByLabel('Prompt', { exact: true })
      .fill('Should every town have a community garden?');
    await sheet.getByRole('button', { name: 'Create Assignment', exact: true }).click();
    await expectCelebration(page, '1-type-page-create');
    expect(await db.assignment.count({ where: { title } })).toBe(1);
  });

  test('free-tier teacher: creating on the new assignment page celebrates', async ({ page }) => {
    await listenForYawp(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await login(page, 'dev.teacher.free@yawp.local');
    await page.goto(`/app/assignments/new?classId=${klass.id}`);
    await expect(page.getByTestId('assignment-builder-v3')).toBeVisible();
    const title = `Yawp celebration builder ${Date.now()}`;
    createdTitles.push(title);
    await page.locator('#abv3-title').fill(title);
    await page
      .locator('#abv3-prompt')
      .fill('Write one sentence about the main character’s choice.');
    await page.getByRole('button', { name: 'Create assignment' }).click();
    await expectCelebration(page, '2-new-assignment-page-create');
    expect(await db.assignment.count({ where: { title } })).toBe(1);
  });

  test('paid teacher: no celebration', async ({ page }) => {
    await listenForYawp(page);
    await login(page, 'dev.teacher@yawp.local');
    const paidClass = await db.class.findFirstOrThrow({
      where: {
        isArchived: false,
        teachers: { some: { user: { email: 'dev.teacher@yawp.local' } } },
      },
      select: { id: true },
    });
    await page.goto(`/app/assignments/new?classId=${paidClass.id}`);
    await expect(page.getByTestId('assignment-builder-v3')).toBeVisible();
    const title = `Yawp celebration paid ${Date.now()}`;
    createdTitles.push(title);
    await page.locator('#abv3-title').fill(title);
    await page.locator('#abv3-prompt').fill('A paid-school prompt.');
    await page.getByRole('button', { name: 'Create assignment' }).click();
    await expect(page).not.toHaveURL(/\/app\/assignments\/new(?:\?|$)/, { timeout: 20_000 });
    await expect(page.getByTestId('assignment-created-yawp')).toHaveCount(0);
  });
});
