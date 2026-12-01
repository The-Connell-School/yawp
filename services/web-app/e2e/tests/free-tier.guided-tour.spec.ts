import { createCookieSessionStorage } from 'react-router';
import { mkdir } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from '../test-setup';
import { setFreeTierFlag, setFeatureFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';
import { DOCUMENT_EDITOR_V2_FLAG } from '../../app/domain/document-editor/document-editor-v2-flag';
import {
  teacherLoungeE2eSkipReason,
  teacherLoungeE2eSkipped,
} from '../helpers/teacher-lounge-disabled';

const FREE_TEACHER_EMAIL =
  process.env.E2E_FREE_CLASSROOM_TEACHER_EMAIL ?? 'dev.teacher.free@yawp.local';
const FREE_TEACHER_PASSWORD = 'yawp-dev';
const tourWrites: Record<string, string>[] = [{ tourId: 'dashboard', status: 'completed' }, { intent: 'reset' }];
const shots = process.env.GUIDED_TOURS_SHOTS;
async function shot(page: Page, name: string) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/${name}-impl.png`, animations: 'disabled' });
}

async function capturePair(page: Page, name: string) {
  if (!shots) return;
  await setFeatureFlag('guided-tours', false);
  await page.reload();
  await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
  await shot(page, `${name}-before`);
  await setFeatureFlag('guided-tours', true);
  await page.reload();
  await expect(page.getByTestId('guided-tour-welcome')).toBeVisible();
  await shot(page, name);
}

// seed-e2e marks every tour finished for the free teacher so other specs never
// see a welcome card. These tests clear that first.
async function resetTours() {
  const prisma = createE2EPrismaClient();
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: FREE_TEACHER_EMAIL },
      select: { id: true },
    });
    await prisma.userTour.deleteMany({ where: { userId: user.id } });
  } finally {
    await prisma.$disconnect();
  }
}

async function tourOutcome(tourId: string) {
  const prisma = createE2EPrismaClient();
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: FREE_TEACHER_EMAIL },
      select: { id: true },
    });
    const row = await prisma.userTour.findUnique({
      where: { userId_tourId: { userId: user.id, tourId } },
      select: { status: true },
    });
    return row?.status ?? null;
  } finally {
    await prisma.$disconnect();
  }
}

async function createFreeTeacherScratchDocument() {
  const prisma = createE2EPrismaClient();
  try {
    const membership = await prisma.orgMembership.findFirstOrThrow({
      where: { user: { email: FREE_TEACHER_EMAIL }, role: 'TEACHER' },
      select: { id: true },
    });
    const assignmentType = await prisma.assignmentType.findFirstOrThrow({
      select: { id: true },
    });
    return await prisma.document.create({
      data: {
        title: 'Guided tour scratch document',
        text: 'Enough words for the writing page tour to load.',
        html: '<p>Enough words for the writing page tour to load.</p>',
        membershipId: membership.id,
        assignmentTypeId: assignmentType.id,
      },
      select: { id: true },
    });
  } finally {
    await prisma.$disconnect();
  }
}

/** A free student's Class Starter, submitted in the free teacher's class. */
async function createFreeClassStarterSubmission() {
  const prisma = createE2EPrismaClient();
  try {
    const classAssignment = await prisma.classAssignment.findFirstOrThrow({
      where: {
        assignment: { assignmentType: { kind: 'class_starter' } },
        class: {
          teachers: { some: { user: { email: FREE_TEACHER_EMAIL } } },
          students: { some: { user: { email: 'dev.student.free@yawp.local' } } },
        },
      },
      select: {
        id: true,
        assignmentId: true,
        assignment: { select: { assignmentTypeId: true } },
      },
    });
    const student = await prisma.orgMembership.findFirstOrThrow({
      where: { user: { email: 'dev.student.free@yawp.local' }, role: 'STUDENT' },
      select: { id: true },
    });
    const text =
      'I think it is sometimes kind to lie. A small lie can protect someone when the truth does not help.';
    const document = await prisma.document.create({
      data: {
        title: 'Guided tour Class Starter',
        text,
        html: `<p>${text}</p>`,
        membershipId: student.id,
        assignmentId: classAssignment.assignmentId,
        classAssignmentId: classAssignment.id,
        assignmentTypeId: classAssignment.assignment.assignmentTypeId,
      },
      select: { id: true },
    });
    return await prisma.submission.create({
      data: {
        documentId: document.id,
        title: 'Guided tour Class Starter',
        text,
        html: `<p>${text}</p>`,
        submittedAt: new Date(),
      },
      select: { id: true },
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function logInAsFreeTeacher(page: Page) {
  const { submitUnifiedLogin } = await import('../helpers/unified-login');
  await page.goto('/auth/login');
  await page.waitForLoadState('networkidle');
  await submitUnifiedLogin(page, FREE_TEACHER_EMAIL, FREE_TEACHER_PASSWORD);
  await page.waitForURL((url) => url.pathname.startsWith('/app'), {
    timeout: 15000,
  });
}

test.describe.serial('Free tier guided tour', () => {
  test.beforeEach(async () => {
    await setFreeTierFlag(true);
    await setFeatureFlag('guided-tours', true);
    // The seed's editor; the on-screen checks below switch it per test.
    await setFeatureFlag(DOCUMENT_EDITOR_V2_FLAG, true);
    await resetTours();
  });

  test.afterAll(async () => {
    await setFeatureFlag('guided-tours', false);
    await setFreeTierFlag(true);
  });

  for (const width of [1280, 390]) {
    test(`onboarding keeps tours hidden until approval at ${width}px`, async ({ page }) => {
      const prisma = createE2EPrismaClient();
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: FREE_TEACHER_EMAIL },
        include: { memberships: { include: { organization: true } } },
      });
      const organizationId = user.memberships.find(
        membership => membership.organization.plan === 'FREE_CLASSROOM'
      )!.organizationId;
      const original = await prisma.freeTierApplication.findUnique({
        where: { email: FREE_TEACHER_EMAIL },
      });
      const application = await prisma.freeTierApplication.upsert({
        where: { email: FREE_TEACHER_EMAIL },
        create: {
          email: FREE_TEACHER_EMAIL, userId: user.id,
          name: 'Local tour teacher', schoolName: 'Local tour fixture',
          location: 'Local', gradeLevel: '11', status: 'ACCOUNT_CREATED',
        },
        update: { status: 'ACCOUNT_CREATED', organizationId: null, starterClassName: null, starterClassGrade: null },
      });
      const emailCount = await prisma.freeTierEmailLog.count({ where: { applicationId: application.id } });
      try {
        await setFeatureFlag('free-tier', true);
        await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
        await logInAsFreeTeacher(page);
        await page.goto('/app');
        await expect(page).toHaveURL(/\/app\/free-tier\/onboarding$/);
        await expect(page.getByRole('heading', { name: 'Let’s set up your classroom' })).toBeVisible();
        await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Tour this page' })).toHaveCount(0);
        await expect(page.locator('[aria-current="step"]')).toContainText('Set up your class');
        await shot(page, `onboarding-${width}-class`);
        await page.getByLabel('Class name').fill('AP English 11');
        await page.getByLabel('Grade').selectOption('11');
        await page.getByRole('button', { name: 'Create my class', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'One last step: your administrator’s approval' })).toBeVisible();
        await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
        await shot(page, `onboarding-${width}-administrator`);
        expect(await tourOutcome('dashboard')).toBeNull();
        expect(await prisma.freeTierEmailLog.count({ where: { applicationId: application.id } })).toBe(emailCount);

        // Approval is a local fixture transition; no approval request is sent.
        await prisma.freeTierApplication.update({
          where: { id: application.id }, data: { status: 'APPROVED', organizationId },
        });
        await page.goto('/app');
        await expect(page.getByTestId('guided-tour-welcome')).toBeVisible();
        await shot(page, `onboarding-${width}-approved-tour`);
      } finally {
        if (original) {
          await prisma.freeTierApplication.update({
            where: { id: original.id },
            data: {
              status: original.status,
              organizationId: original.organizationId,
              starterClassName: original.starterClassName,
              starterClassGrade: original.starterClassGrade,
            },
          });
        } else {
          await prisma.freeTierApplication.delete({ where: { id: application.id } });
        }
        await setFeatureFlag('free-tier', false);
        await prisma.$disconnect();
      }
    });
  }

  test('dashboard welcome card walks through the tour step by step', async ({
    page,
  }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app');

    const welcome = page.getByRole('dialog', { name: /Welcome to Yawp!/i });
    await expect(welcome).toBeVisible();
    await capturePair(page, 'welcome');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'welcome-mobile');
    await page.setViewportSize({ width: 1280, height: 720 });
    await welcome.getByRole('button', { name: 'Take a tour' }).click();
    await expect(welcome).toBeHidden();

    const step = page.getByTestId('guided-tour-step');
    await expect(step).toBeVisible();
    await expect(page.getByTestId('guided-tour-spotlight')).toBeVisible();
    await shot(page, 'spotlight');

    // Class, assignment tiles, grading, then the whole sidebar.
    await expect(step).toContainText('Step 1 of 4');
    await expect(step.getByRole('heading', { name: 'Your class' })).toBeVisible();
    await expect(
      page.locator('[data-tour="dashboard-classes"]')
    ).toHaveAttribute('data-tour-active', 'true');

    await step.getByRole('button', { name: 'Next' }).click();
    await expect(step).toContainText('Step 2 of 4');
    await expect(step.getByRole('heading', { name: 'Assignment types' })).toBeVisible();
    await expect(step).toContainText('+ sign');
    await expect(
      page.locator('[data-tour="dashboard-assignments"]')
    ).toHaveAttribute('data-tour-active', 'true');
    await shot(page, 'spotlight-assignments');
    await step.getByRole('button', { name: 'Previous step' }).click();
    await expect(step).toContainText('Step 1 of 4');
    await step.getByRole('button', { name: 'Next' }).click();

    await step.getByRole('button', { name: 'Next' }).click();
    await expect(step).toContainText('Step 3 of 4');
    await expect(step.getByRole('heading', { name: 'Grading' })).toBeVisible();
    await expect(
      page.locator('[data-tour="dashboard-grading"]')
    ).toHaveAttribute('data-tour-active', 'true');
    await expect(page.locator('[data-tour="app-nav"]')).not.toHaveAttribute(
      'data-tour-active',
      'true'
    );
    await shot(page, 'spotlight-grading');

    await step.getByRole('button', { name: 'Next' }).click();
    await expect(step).toContainText('Step 4 of 4');
    await expect(step.getByRole('heading', { name: 'Your sidebar' })).toBeVisible();
    await expect(page.locator('[data-tour="app-nav"]')).toHaveAttribute(
      'data-tour-active',
      'true'
    );

    await step.getByRole('button', { name: 'Finish' }).click();
    await expect(step).toBeHidden();
    await expect(page.getByTestId('guided-tour-spotlight')).toBeHidden();
    await expect.poll(() => tourOutcome('dashboard')).toBe('completed');

    // Finished tours stay finished on the next visit.
    await page.reload();
    await expect(
      page.getByRole('dialog', { name: /Welcome to Yawp!/i })
    ).toHaveCount(0);
  });

  test('skip hides a page tour for this session, and it can be replayed', async ({
    page,
    browser,
  }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app/my-classes');

    const welcome = page.getByRole('dialog', {
      name: /Welcome to My Classes/i,
    });
    await expect(welcome).toBeVisible();
    await capturePair(page, 'my-classes');
    await welcome.getByRole('button', { name: 'Skip' }).click();
    await expect(welcome).toBeHidden();
    await expect.poll(() => tourOutcome('my-classes')).toBe('dismissed');

    await page.reload();
    await expect(
      page.getByRole('dialog', { name: /Welcome to My Classes/i })
    ).toHaveCount(0);

    await page.getByTestId('app-nav-settings').click();
    await shot(page, 'page-replay-control');
    await page.getByRole('button', { name: 'Tour this page' }).click();
    await expect(page.getByTestId('guided-tour-step')).toContainText(
      'Step 1 of'
    );
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('guided-tour-step')).toBeHidden();

    // Skipping is not finishing: the next time they log in, it greets them again.
    const nextLogin = await browser.newContext({
      baseURL: new URL(page.url()).origin,
    });
    const nextPage = await nextLogin.newPage();
    try {
      await logInAsFreeTeacher(nextPage);
      await expect(
        nextPage.getByRole('dialog', { name: /Welcome to Yawp!/i })
      ).toBeVisible();
      await nextPage.goto('/app/my-classes');
      await expect(
        nextPage.getByRole('dialog', { name: /Welcome to My Classes/i })
      ).toBeVisible();
    } finally {
      await nextLogin.close();
    }
  });

  test('skipped welcome returns after signing out and signing in in the same tab', async ({ page }) => {
    await logInAsFreeTeacher(page);
    const welcome = page.getByTestId('guided-tour-welcome');
    await expect(welcome).toBeVisible();
    await welcome.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect.poll(() => tourOutcome('dashboard')).toBe('dismissed');
    await page.request.post('/auth/logout');
    await logInAsFreeTeacher(page);
    await expect(welcome).toBeVisible();
  });

  test('standalone assignment page tour anchors empty class performance summary', async ({
    page,
  }) => {
    await logInAsFreeTeacher(page);
    const prisma = createE2EPrismaClient();
    let assignmentUrl = '';
    try {
      const membership = await prisma.orgMembership.findFirstOrThrow({
        where: { user: { email: FREE_TEACHER_EMAIL }, role: 'TEACHER' },
        select: { organizationId: true },
      });
      const klass = await prisma.class.findFirstOrThrow({
        where: {
          school: { organizationId: membership.organizationId },
          isArchived: false,
        },
      });
      const classAssignment = await prisma.classAssignment.findFirstOrThrow({
        where: { classId: klass.id },
        select: { assignmentId: true },
      });
      assignmentUrl = `/app/assignments/${classAssignment.assignmentId}?classId=${klass.id}`;
    } finally {
      await prisma.$disconnect();
    }

    await page.goto(assignmentUrl);
    await page.setViewportSize({ width: 1130, height: 800 });
    await shot(page, 'teacher-assignment-welcome-1130');

    const welcome = page.getByTestId('guided-tour-welcome');
    await expect(welcome.getByRole('heading', { name: 'Your assignment' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await shot(page, 'teacher-assignment-welcome-desktop');
    await welcome.getByRole('button', { name: 'Take a tour' }).click();

    const step = page.getByTestId('guided-tour-step');
    await expect(step).toContainText('Step 1 of 4');
    await step.getByRole('button', { name: 'Next', exact: true }).click();
    await step.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
      step.getByRole('heading', { name: 'Class performance summary', exact: true })
    ).toBeVisible();
    await expect(page.locator('[data-tour="assignment-class-summary"]')).toHaveAttribute(
      'data-tour-active',
      'true'
    );
    await expect(page.getByTestId('class-insight-panel-subtitle')).toBeVisible();
    await shot(page, 'teacher-assignment-summary-step-desktop');
  });

  test('class page tour points at the student join link', async ({ page }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app/my-classes');
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.locator('a[href^="/app/my-classes/"]').first().click();
    await page.waitForURL(/\/app\/my-classes\/[^/]+$/);

    const welcome = page.getByRole('dialog', {
      name: /Welcome to your class/i,
    });
    await expect(welcome).toBeVisible();
    await capturePair(page, 'class');
    await welcome.getByRole('button', { name: 'Take a tour' }).click();
    const step = page.getByTestId('guided-tour-step');
    await expect(step).toContainText('Student join link');
    await expect(page.locator('[data-tour="class-join-link"]')).toHaveAttribute(
      'data-tour-active',
      'true'
    );
  });

  for (const { path, welcome } of [
    { path: '/app/assignments', welcome: /Welcome to My Assignments/i },
    { path: '/app/documents', welcome: /Welcome to Documents/i },
    { path: '/app/writing-lessons', welcome: /Welcome to Writing Practice/i },
    {
      path: '/app/teacher-trainings',
      welcome: /Welcome to the Teacher's Lounge/i,
    },
    { path: '/app/lesson-planner', welcome: /Welcome to the Lesson Planner/i },
    { path: '/app/organization/classes', welcome: /Welcome to Organization/i },
  ]) {
    test(`${path} has its own tour`, async ({ page }) => {
      if (path === '/app/teacher-trainings' && (await teacherLoungeE2eSkipped())) {
        test.skip(true, teacherLoungeE2eSkipReason);
      }
      await logInAsFreeTeacher(page);
      await page.goto(path);

      const card = page.getByRole('dialog', { name: welcome });
      await expect(card).toBeVisible();
      await capturePair(page, path.replace('/app/', '').replaceAll('/', '-'));
      await card.getByRole('button', { name: 'Take a tour' }).click();

      const step = page.getByTestId('guided-tour-step');
      await expect(step).toContainText('Step 1 of');
      // The first step points at something real on the page, not a
      // centered fallback card.
      await expect(page.locator('[data-tour-active="true"]')).toHaveCount(1);
      await expect(page.getByTestId('guided-tour-spotlight')).toBeVisible();
      if (path === '/app/organization/classes') {
        await shot(page, 'organization-step-desktop');
        await page.setViewportSize({ width: 390, height: 844 });
        await shot(page, 'organization-step-mobile');
        await expect(step.getByRole('heading', { name: 'Your organization', exact: true })).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(step).toBeHidden();
    });
  }

  for (const type of [
    'Class Starter',
    'Exit Ticket',
    '5-Paragraph Essay',
    'Pre-writing',
    'Thesis Builder',
    'CER Paragraph',
  ]) {
    test(`clicking into ${type} shows that type's tour`, async ({ page }) => {
      await logInAsFreeTeacher(page);
      await page.goto('/app');
      await page.getByRole('button', { name: 'Skip' }).click();
      await page
        .locator('[data-tour="dashboard-assignments"]')
        .getByText(type, { exact: true })
        .first()
        .click();
      await page.waitForURL(/\/app\/assignment-types\/[^/]+$/);

      const card = page.getByRole('dialog', {
        name: new RegExp(`Welcome to ${type}`, 'i'),
      });
      await expect(card).toBeVisible();
      await capturePair(page, `type-${type.toLowerCase().replaceAll(' ', '-')}`);
      await card.getByRole('button', { name: 'Take a tour' }).click();

      // The first step is how to create one: the New menu.
      const step = page.getByTestId('guided-tour-step');
      await expect(step).toContainText('Step 1 of');
      await expect(page.locator('[data-tour="type-new"]')).toHaveAttribute(
        'data-tour-active',
        'true'
      );
      // Closing partway through is not skipping: the welcome card comes back.
      await page.keyboard.press('Escape');
      await expect(step).toBeHidden();
      await page.reload();
      await expect(card).toBeVisible();
      expect(
        await tourOutcome(`type-${type.toLowerCase().replace(' ', '-')}`)
      ).toBeNull();
    });
  }

  test('opening a document for the first time shows the writing page tour', async ({
    page,
  }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app');
    await page.getByRole('button', { name: 'Skip' }).click();
    await page
      .locator('[data-tour="dashboard-assignments"]')
      .getByText('Class Starter', { exact: true })
      .first()
      .click();
    await page.waitForURL(/\/app\/assignment-types\/[^/]+$/);
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Document' }).click();
    await page.waitForURL(/\/app\/documents\/[^/?]+/);

    const card = page.getByRole('dialog', {
      name: /Welcome to the writing page/i,
    });
    await expect(card).toBeVisible();
    await capturePair(page, 'document');
    await card.getByRole('button', { name: 'Take a tour' }).click();
    const step = page.getByTestId('guided-tour-step');
    await expect(step).toContainText('Step 1 of');
    await expect(page.locator('[data-tour-active="true"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('document-actions-menu')).toBeFocused();

    // The page has no sidebar, so its menu offers the tour again.
    await page.getByTestId('document-actions-menu').click();
    await page.getByRole('menuitem', { name: 'Tour this page' }).click();
    await expect(step).toContainText('Step 1 of');
  });

  // Common laptop windows once the browser's own bars are taken off. The
  // 1504x740 one is a 2256x1504 screen at 150% scaling, where the Comments
  // step used to open above the top of the window.
  // Production still serves the first editor to most teachers; the e2e seed
  // turns the second one on, so both are checked.
  for (const viewport of [
    { width: 1280, height: 640 },
    { width: 1366, height: 680 },
    { width: 1440, height: 760 },
    { width: 1504, height: 740 },
    { width: 1920, height: 960 },
  ])
  for (const editorV2 of [false, true]) {
    test(`every writing page tour step stays on screen at ${viewport.width}x${viewport.height} in editor ${editorV2 ? 'v2' : 'v1'}`, async ({
      page,
    }) => {
      await setFeatureFlag(DOCUMENT_EDITOR_V2_FLAG, editorV2);
      const document = await createFreeTeacherScratchDocument();
      await page.setViewportSize(viewport);
      await logInAsFreeTeacher(page);
      await page.goto(`/app/documents/${document.id}`);
      const card = page.getByRole('dialog', {
        name: /Welcome to the writing page/i,
      });
      await card.getByRole('button', { name: 'Take a tour' }).click();

      const step = page.getByTestId('guided-tour-step');
      await expect(step).toContainText('Step 1 of');
      const total = Number(
        (await step.textContent())?.match(/Step 1 of (\d+)/)?.[1]
      );
      expect(total).toBeGreaterThanOrEqual(4);

      for (let index = 1; index <= total; index += 1) {
        await expect(step).toContainText(`Step ${index} of ${total}`);
        // Let the card settle after the page scrolls the step into view.
        await page.waitForTimeout(400);
        const box = await step.boundingBox();
        expect(box, `step ${index}`).not.toBeNull();
        expect.soft(box!.y, `step ${index} top`).toBeGreaterThanOrEqual(0);
        expect.soft(box!.x, `step ${index} left`).toBeGreaterThanOrEqual(0);
        expect.soft(box!.y + box!.height, `step ${index} bottom`).toBeLessThanOrEqual(
          viewport.height
        );
        expect.soft(box!.x + box!.width, `step ${index} right`).toBeLessThanOrEqual(
          viewport.width
        );
        await shot(
          page,
          `document-${editorV2 ? 'v2' : 'v1'}-step-${index}-${viewport.width}x${viewport.height}`
        );
        await step
          .getByRole('button', { name: index === total ? 'Finish' : 'Next' })
          .click();
      }
      await expect(step).toHaveCount(0);
    });
  }

  test('grading a Class Starter shows the Grading Assistant tour, on screen at laptop size', async ({
    page,
  }) => {
    const submission = await createFreeClassStarterSubmission();
    await page.setViewportSize({ width: 1280, height: 720 });
    await logInAsFreeTeacher(page);
    await page.goto(`/app/submissions/${submission.id}`);
    const welcome = page.getByTestId('guided-tour-welcome');
    await expect(welcome).toBeVisible();
    await expect(welcome).toContainText('Grading Assistant');
    await welcome.getByRole('button', { name: 'Take a tour' }).click();
    const titles = [
      'Grading Assistant',
      'Total points',
      'Overall Feedback',
      'Rubric',
      'Comment on the writing',
      'Save, then release',
    ];
    for (const [index, title] of titles.entries()) {
      const card = page.getByTestId('guided-tour-step');
      await expect(card).toContainText(title);
      const box = await card.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
      expect(box!.y + box!.height).toBeLessThanOrEqual(720);
      await card
        .getByRole('button', { name: index === titles.length - 1 ? 'Finish' : /Next/ })
        .click();
    }
    await expect(page.getByTestId('guided-tour-step')).toHaveCount(0);
    await expect.poll(() => tourOutcome('grading-assistant')).toBe('completed');
  });

  test('Restart all tours brings every welcome card back', async ({ page }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app');
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect.poll(() => tourOutcome('dashboard')).toBe('dismissed');
    await page.reload();
    await expect(
      page.getByRole('dialog', { name: /Welcome to Yawp!/i })
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Settings' }).click();
    await shot(page, 'restart-control');
    await page.getByRole('button', { name: 'Restart all tours' }).click();

    await expect(
      page.getByRole('dialog', { name: /Welcome to Yawp!/i })
    ).toBeVisible();
    await expect.poll(() => tourOutcome('dashboard')).toBeNull();
    await shot(page, 'restart-welcome');
  });

  test('the independent tour flag hides controls and rejects forged writes', async ({ page }) => {
    await logInAsFreeTeacher(page);
    await setFeatureFlag('guided-tours', false);
    await page.goto('/app');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await shot(page, 'flag-off-before');
    await expect(page.getByRole('button', { name: 'Tour this page' })).toHaveCount(0);
    for (const form of tourWrites) {
      const response = await page.request.post('/api/guided-tours', { form });
      expect(response.status()).toBe(404);
    }
    expect(await tourOutcome('dashboard')).toBeNull();
  });

  test('keyboard focus returns to replay control and reduced motion disables animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await logInAsFreeTeacher(page);
    await page.goto('/app');
    const welcome = page.getByTestId('guided-tour-welcome');
    await expect(welcome).toBeVisible();
    expect(await welcome.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    await welcome.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByTestId('app-nav-settings').click();
    const replay = page.getByRole('button', { name: 'Tour this page', exact: true });
    await replay.focus();
    await page.keyboard.press('Enter');
    await expect(replay).toHaveCount(0);
    const step = page.getByTestId('guided-tour-step');
    await expect(step.getByRole('button', { name: 'Next', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(step.getByRole('button', { name: 'Close tour' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(step).toBeHidden();
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  });

  test('read-only impersonation hides controls and rejects completion and reset', async ({ page, context }) => {
    await logInAsFreeTeacher(page);
    const storage = createCookieSessionStorage({ cookie: { name: 'en_session', path: '/', secrets: process.env.SESSION_SECRET!.split(',') } });
    const cookie = (await context.cookies()).find(c => c.name === 'en_session')!;
    const session = await storage.getSession(`en_session=${cookie.value}`);
    session.set('impersonationMode', 'read-only');
    session.set('impersonatorUserId', 'local-reviewer');
    const signed = await storage.commitSession(session);
    await context.addCookies([{ name: 'en_session', value: signed.split(';')[0].slice('en_session='.length), url: new URL(page.url()).origin }]);
    await page.goto('/app');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tour this page' })).toHaveCount(0);
    for (const form of tourWrites) {
      expect((await page.request.post('/api/guided-tours', { form })).status()).toBe(403);
    }
    expect(await tourOutcome('dashboard')).toBeNull();
  });

  test("offers Don't show again after a page was skipped once", async ({ page }) => {
    await logInAsFreeTeacher(page);
    await page.goto('/app/my-classes');
    await expect(page.getByTestId('guided-tour-welcome')).toBeVisible();
    await expect(page.getByTestId('guided-tour-dont-show-again')).toHaveCount(0);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.goto('/app');
    await page.goto('/app/my-classes');
    await expect(page.getByTestId('guided-tour-welcome')).toBeVisible();
    await expect(page.getByTestId('guided-tour-dont-show-again')).toBeVisible();
    await page.getByTestId('guided-tour-dont-show-again').click();
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.goto('/app/assignments');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await page.getByTestId('app-nav-settings').click();
    await page.getByRole('button', { name: 'Tour this page' }).click();
    await expect(page.getByTestId('guided-tour-spotlight')).toBeVisible();
  });

  test('no tour when the free_tier flag is off', async ({ page }) => {
    await logInAsFreeTeacher(page);
    await setFreeTierFlag(false);
    await page.goto('/app');
    await expect(page.getByRole('dialog', { name: /Welcome to/i })).toHaveCount(
      0
    );
    await expect(
      page.getByRole('button', { name: 'Tour this page' })
    ).toHaveCount(0);
  });
});

test('teachers at paid accounts never see the free tier tour', async ({
  page,
  signIn,
  e2eContext,
}) => {
  await setFreeTierFlag(true);
  await setFeatureFlag('guided-tours', true);
  await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
  await page.goto('/app');
  await expect(page.getByTestId('app._index')).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Welcome to/i })).toHaveCount(
    0
  );
  await expect(
    page.getByRole('button', { name: 'Tour this page' })
  ).toHaveCount(0);
  for (const form of tourWrites) {
    expect((await page.request.post('/api/guided-tours', { form })).status()).toBe(404);
  }
  await setFeatureFlag('guided-tours', false);
});

test('students never receive teacher tours or persistence even with both gates on', async ({ page, signIn, e2eContext }) => {
  await setFreeTierFlag(true);
  await setFeatureFlag('guided-tours', true);
  try {
    await signIn('dev.student.free@yawp.local', 'yawp-dev');
    await page.goto('/app');
    await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tour this page' })).toHaveCount(0);
    for (const form of tourWrites) {
      expect((await page.request.post('/api/guided-tours', { form })).status()).toBe(404);
    }
  } finally { await setFeatureFlag('guided-tours', false); }
});
