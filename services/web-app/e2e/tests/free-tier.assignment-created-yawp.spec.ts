import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createE2EPrismaClient } from '../prisma-client';
import { setFeatureFlag } from '../feature-flags';
import { YAWP_ON_ASSIGNMENT_CREATE_FLAG } from '../../app/domain/feature-flags/feature-flags';
import { submitUnifiedLogin } from '../helpers/unified-login';
import {
  expectNewAssignmentBuilderPage,
  fillAndCreateOnAssignmentBuilderV3,
} from '../helpers/assignment-builder-v3-page';

/**
 * Brian (Nov 30): the Yawp! celebration (confetti, the logo rising, and his
 * "Yaaawp!") plays every time a free-tier teacher creates an assignment, not
 * only the first one. Brian (Dec 11): school (paid) teachers get it too, where
 * the yawp-on-assignment-create flag is on for their school.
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

async function login(page: Page, email: string, password = 'yawp-dev') {
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, email, password);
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
    await setFeatureFlag(YAWP_ON_ASSIGNMENT_CREATE_FLAG, false);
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
    // The type page now opens the same full-page builder (#1042).
    await expectNewAssignmentBuilderPage(page);
    const title = `Yawp celebration type page ${Date.now()}`;
    createdTitles.push(title);
    await fillAndCreateOnAssignmentBuilderV3(page, {
      title,
      prompt: 'Should every town have a community garden?',
    });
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

  async function createAsPaidTeacher(page: Page, label: string) {
    // The school teacher the e2e seed always creates.
    await login(page, 'teacher.e2e@yawp.test', 'teacher-e2e-password');
    const paidClass = await db.class.findFirstOrThrow({
      where: {
        isArchived: false,
        teachers: { some: { user: { email: 'teacher.e2e@yawp.test' } } },
      },
      select: { id: true },
    });
    await page.goto(`/app/assignments/new?classId=${paidClass.id}`);
    await expect(page.getByTestId('assignment-builder-v3')).toBeVisible();
    const title = `Yawp celebration paid ${label} ${Date.now()}`;
    createdTitles.push(title);
    await page.locator('#abv3-title').fill(title);
    await page.locator('#abv3-prompt').fill('A paid-school prompt.');
    await page.getByRole('button', { name: 'Create assignment' }).click();
    return title;
  }

  test('paid teacher, flag off: no celebration', async ({ page }) => {
    await setFeatureFlag(YAWP_ON_ASSIGNMENT_CREATE_FLAG, false);
    await listenForYawp(page);
    await createAsPaidTeacher(page, 'off');
    await expect(page).not.toHaveURL(/\/app\/assignments\/new(?:\?|$)/, { timeout: 20_000 });
    await expect(page.getByTestId('assignment-created-yawp')).toHaveCount(0);
  });

  test('paid teacher, flag on: creating on the new assignment page celebrates', async ({ page }) => {
    await setFeatureFlag(YAWP_ON_ASSIGNMENT_CREATE_FLAG, true);
    await listenForYawp(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    const title = await createAsPaidTeacher(page, 'on');
    await expectCelebration(page, '3-paid-teacher-create');
    expect(await db.assignment.count({ where: { title } })).toBe(1);
  });

  async function makeSampleDocument(page: Page, typeId = prewriting.id) {
    await page.goto(`/app/assignment-types/${typeId}`);
    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Sample document' }).click();
    await page.waitForURL(/\/app\/documents\/[^/?]+/, { timeout: 20_000 });
  }

  test('free-tier teacher: making a sample document celebrates once', async ({ page }) => {
    await listenForYawp(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await login(page, 'dev.teacher.free@yawp.local');
    await makeSampleDocument(page);
    await expectCelebration(page, '4-sample-document');
    // The param is gone, so a reload doesn't celebrate again.
    expect(page.url()).not.toContain('yawp=1');
    await page.reload();
    await page.waitForTimeout(1_500);
    await expect(page.getByTestId('assignment-created-yawp')).toHaveCount(0);
  });

  test('paid teacher: sample document celebrates with the flag on, not off', async ({ page }) => {
    await listenForYawp(page);
    // The school teacher the e2e seed always creates.
    await login(page, 'teacher.e2e@yawp.test', 'teacher-e2e-password');
    // The e2e school's own course type (Pre-writing is a free-bundle type).
    const course = await db.assignmentType.findFirstOrThrow({
      where: { title: 'E2E Course', archivedAt: null },
      select: { id: true },
    });
    await setFeatureFlag(YAWP_ON_ASSIGNMENT_CREATE_FLAG, false);
    await makeSampleDocument(page, course.id);
    expect(page.url()).not.toContain('yawp=1');
    await page.waitForTimeout(1_500);
    await expect(page.getByTestId('assignment-created-yawp')).toHaveCount(0);
    await setFeatureFlag(YAWP_ON_ASSIGNMENT_CREATE_FLAG, true);
    await makeSampleDocument(page, course.id);
    await expectCelebration(page, '5-paid-sample-document');
  });
});
