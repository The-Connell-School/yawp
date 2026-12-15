import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setFeatureFlag } from '../feature-flags';
import { YAWP_ON_STUDENT_SUBMIT_FLAG } from '../../app/domain/feature-flags/feature-flags';

/**
 * Brian (Dec 14): when a student submits, the Yawp! celebration (confetti and
 * the logo) always plays. Every assignment builder has a Celebration sound
 * switch; it decides only whether Brian's "Yaaawp!" plays with it. Rolled out
 * behind yawp-on-student-submit.
 */
const db = createE2EPrismaClient();
const evidence = process.env.STUDENT_SUBMIT_YAWP_SHOTS;
const createdDocumentIds: string[] = [];
const createdTitles: string[] = [];
let seededAssignmentId = '';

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
  const played = await page.evaluate(
    () => (window as unknown as { __yawpPlayed?: string[] }).__yawpPlayed ?? []
  );
  return played.filter((src) => src.endsWith('/lesson-planner/sounds/yaaawp.mp3'));
}

/** A fresh draft for the seeded student, on the seeded class assignment. */
async function freshDraft(fromDocumentId: string) {
  const source = await db.document.findUniqueOrThrow({
    where: { id: fromDocumentId },
    select: {
      membershipId: true,
      assignmentTypeId: true,
      assignmentId: true,
      classAssignmentId: true,
    },
  });
  seededAssignmentId = source.assignmentId ?? seededAssignmentId;
  const text = `My essay argues that every town needs a library. ${Date.now()}`;
  const doc = await db.document.create({
    data: {
      title: 'Yawp on submit draft',
      text,
      html: `<p>${text}</p>`,
      revision: 1,
      membershipId: source.membershipId,
      assignmentTypeId: source.assignmentTypeId,
      assignmentId: source.assignmentId,
      classAssignmentId: source.classAssignmentId,
    },
    select: { id: true },
  });
  createdDocumentIds.push(doc.id);
  return { documentId: doc.id, assignmentId: source.assignmentId! };
}

async function submit(page: Page) {
  await expect(page.getByTestId('document-submit-button')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByTestId('document-submit-button').click();
  await expect(page.getByTestId('document-submit-confirm-popover')).toBeVisible();
  await page.getByTestId('document-finalize-submit').click();
}

test.afterAll(async () => {
  try {
    // Submissions keep an audit trail, so the drafts are soft-deleted.
    await db.document.updateMany({
      where: { id: { in: createdDocumentIds } },
      data: { deletedAt: new Date() },
    });
    await db.assignment.deleteMany({ where: { title: { in: createdTitles } } });
    if (seededAssignmentId) {
      await db.assignment.update({
        where: { id: seededAssignmentId },
        data: { celebrationSoundEnabled: true },
      });
    }
  } finally {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, false);
    await db.$disconnect();
  }
});

test.describe.serial('Yawp! celebration on student submit', () => {
  test('a teacher turns the Celebration sound off in the new assignment builder', async ({
    page,
    signIn,
  }) => {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, true);
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn('teacher.e2e@yawp.test', 'teacher-e2e-password');
    const paidClass = await db.class.findFirstOrThrow({
      where: {
        isArchived: false,
        teachers: { some: { user: { email: 'teacher.e2e@yawp.test' } } },
      },
      select: { id: true },
    });
    await page.goto(`/app/assignments/new?classId=${paidClass.id}`);
    await expect(page.getByTestId('assignment-builder-v3')).toBeVisible();
    const soundSwitch = page.locator('#abv3-celebration-sound');
    await expect(soundSwitch).toBeVisible();
    await expect(soundSwitch).toBeChecked();
    await soundSwitch.scrollIntoViewIfNeeded();
    await capture(page, '1-builder-celebration-sound-switch');
    await soundSwitch.click();
    await expect(soundSwitch).not.toBeChecked();

    const title = `Yawp on submit quiet ${Date.now()}`;
    createdTitles.push(title);
    await page.locator('#abv3-title').fill(title);
    await page.locator('#abv3-prompt').fill('Should every town have a library?');
    await page.getByRole('button', { name: 'Create assignment' }).click();
    await expect
      .poll(
        async () =>
          (
            await db.assignment.findFirst({
              where: { title },
              select: { celebrationSoundEnabled: true },
            })
          )?.celebrationSoundEnabled,
        { timeout: 20_000 }
      )
      .toBe(false);
  });

  test('the builder hides the switch where the flag is off', async ({ page, signIn }) => {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, false);
    await signIn('teacher.e2e@yawp.test', 'teacher-e2e-password');
    await page.goto('/app/assignments/new');
    await expect(page.getByTestId('assignment-builder-v3')).toBeVisible();
    await expect(page.locator('#abv3-celebration-sound')).toHaveCount(0);
  });

  test('a student submits: confetti, the logo, and the Yaaawp!', async ({
    page,
    signIn,
    e2eContext,
    helpers,
  }) => {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, true);
    const { documentId, assignmentId } = await freshDraft(e2eContext.editedDocumentId);
    await db.assignment.update({
      where: { id: assignmentId },
      data: { celebrationSoundEnabled: true },
    });
    await listenForYawp(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await signIn('jdoe@brock.software', 'johndoe');
    await helpers.openDocument(documentId, { retry: true });
    await submit(page);

    const celebration = page.getByTestId('student-submit-yawp');
    await expect(celebration).toHaveCount(1, { timeout: 15_000 });
    await expect(celebration).toHaveAttribute('data-yawp-sound', 'on');
    await expect(celebration.getByTestId('celebration-logo')).toBeVisible();
    await expect(celebration.getByTestId('celebration-confetti')).toBeVisible();
    await page.waitForTimeout(700);
    await capture(page, '2-student-submit-celebration');
    // Gone on its own in about three seconds; it never takes a click.
    await expect(celebration).toHaveCount(0, { timeout: 6_000 });
    expect(await yawpsPlayed(page)).toHaveLength(1);
  });

  test('with the sound switched off: the celebration plays, silently', async ({
    page,
    signIn,
    e2eContext,
    helpers,
  }) => {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, true);
    const { documentId, assignmentId } = await freshDraft(e2eContext.editedDocumentId);
    await db.assignment.update({
      where: { id: assignmentId },
      data: { celebrationSoundEnabled: false },
    });
    await listenForYawp(page);
    await signIn('jdoe@brock.software', 'johndoe');
    await helpers.openDocument(documentId, { retry: true });
    await submit(page);

    const celebration = page.getByTestId('student-submit-yawp');
    await expect(celebration).toHaveCount(1, { timeout: 15_000 });
    await expect(celebration).toHaveAttribute('data-yawp-sound', 'off');
    await expect(celebration.getByTestId('celebration-logo')).toBeVisible();
    await expect(celebration).toHaveCount(0, { timeout: 6_000 });
    expect(await yawpsPlayed(page)).toHaveLength(0);
  });

  test('flag off: no celebration', async ({ page, signIn, e2eContext, helpers }) => {
    await setFeatureFlag(YAWP_ON_STUDENT_SUBMIT_FLAG, false);
    const { documentId } = await freshDraft(e2eContext.editedDocumentId);
    await listenForYawp(page);
    await signIn('jdoe@brock.software', 'johndoe');
    await helpers.openDocument(documentId, { retry: true });
    await submit(page);
    await expect(page.getByText('Submitted').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1_000);
    await expect(page.getByTestId('student-submit-yawp')).toHaveCount(0);
    expect(await yawpsPlayed(page)).toHaveLength(0);
  });
});
