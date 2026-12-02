import { createCookieSessionStorage } from 'react-router';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { createE2EPrismaClient } from '../prisma-client';
import { provisionFreeClassroomForE2E } from '../helpers/provision-free-classroom-for-e2e';
import { seedSiteLicenseLockedCatalogForE2E } from '../helpers/seed-site-license-locked-catalog-for-e2e';
import { dashboardAssignmentTileOverlapIssues } from '../helpers/dashboard-assignment-tile-overlap';
import { expectGiveFeedbackAccessible } from '../helpers/dev-panel-feedback';
import { expectNewAssignmentBuilderPage } from '../helpers/assignment-builder-v3-page';
import { openClassAssignmentsTab } from '../test-helpers';
import { FREE_CLASSROOM_BUNDLE_TILE_LABELS } from '../../app/domain/free-tier/inapp-usage';
if (!process.env.CLASS_STEP_PORT) {
  throw new Error(
    'Run class-step tests with ./bin/project test --profile free-tier-locked-preview-browser'
  );
}
process.env.E2E_DATABASE_URL ??= process.env.DATABASE_URL;
const prisma = createE2EPrismaClient();
const shots = process.env.LOCKED_PREVIEW_EVIDENCE_DIR;
const users: string[] = [];
const apps: string[] = [];
const flagName = 'feature_flag.free_tier';

async function flag(enabled: boolean) {
  await prisma.setting.upsert({
    where: { name: flagName },
    create: { name: flagName, value: String(enabled), valueType: 'boolean' },
    update: { value: String(enabled) },
  });
}

async function lessonPlannerFlag(enabled: boolean) {
  const name = 'feature_flag.lesson_planner';
  await prisma.setting.upsert({
    where: { name },
    create: { name, value: String(enabled), valueType: 'boolean' },
    update: { value: String(enabled) },
  });
}

async function demoFeedbackFlag(enabled: boolean) {
  const name = 'feature_flag.demo-feedback-widget';
  await prisma.setting.upsert({
    where: { name },
    create: { name, value: String(enabled), valueType: 'boolean' },
    update: { value: String(enabled) },
  });
}

async function fixture(
  gradeLevel = '11',
  status: 'ACCOUNT_CREATED' | 'SENT' | 'MANUAL_REVIEW' = 'ACCOUNT_CREATED'
) {
  const user = await prisma.user.create({
    data: {
      email: `locked-preview-${crypto.randomUUID()}@example.edu`,
      name: 'Grace Okafor',
    },
  });
  users.push(user.id);
  const app = await prisma.freeTierApplication.create({
    data: {
      userId: user.id,
      email: user.email!,
      name: user.name!,
      schoolName: 'Lincoln High',
      location: 'Local',
      gradeLevel,
      status,
    },
  });
  apps.push(app.id);
  if (status === 'SENT') {
    await prisma.freeTierAdminApproval.create({
      data: {
        applicationId: app.id,
        adminName: 'Dr. Patel',
        adminEmail: 'principal@example.test',
        emailCopyVersionHash: 'local-locked-preview',
        firstSentAt: new Date('2026-10-14T15:00:00Z'),
        status: 'PENDING',
      },
    });
  }
  return { user, app };
}

async function expectLockedAppHome(page: import('@playwright/test').Page) {
  await expect(page).toHaveURL(/\/app\/?$/);
}

async function expectLockedPendingDashboardCard(
  page: import('@playwright/test').Page,
  adminName = 'Dr. Patel'
) {
  const card = page
    .locator(
      '.locked-home-pending-banner [data-testid="locked-dashboard-pending-card"], .locked-home-rail-mobile:visible [data-testid="locked-dashboard-pending-card"], .locked-home-rail-desktop:visible [data-testid="locked-dashboard-pending-card"]'
    )
    .first();
  await expect(card).toBeVisible();
  await expect(
    card.getByText(new RegExp(`Awaiting approval from ${adminName}`))
  ).toBeVisible();
}

async function expectNoLockedPendingDashboardCard(
  page: import('@playwright/test').Page
) {
  await expect(page.getByTestId('locked-dashboard-pending-card')).toHaveCount(0);
}

async function login(page: import('@playwright/test').Page, email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const session = await prisma.session.create({
    data: { userId: user.id, expirationDate: new Date(Date.now() + 3600000) },
  });
  const storage = createCookieSessionStorage({
    cookie: {
      name: 'en_session',
      secrets: process.env.SESSION_SECRET!.split(','),
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
    },
  });
  const cookie = await storage.getSession();
  cookie.set('sessionId', session.id);
  const value = (await storage.commitSession(cookie))
    .split(';')[0]
    .slice('en_session='.length);
  await page.context().addCookies([
    {
      name: 'en_session',
      value,
      url: new URL(
        page.url() === 'about:blank'
          ? `http://localhost:${process.env.CLASS_STEP_PORT}`
          : page.url()
      ).origin,
    },
  ]);
}

async function provisionPendingClassroom(appId: string, userId: string) {
  provisionFreeClassroomForE2E(appId);
  const app = await prisma.freeTierApplication.findUniqueOrThrow({
    where: { id: appId },
    select: { organizationId: true },
  });
  expect(app.organizationId).toBeTruthy();
  await prisma.orgMembership.findFirstOrThrow({
    where: { userId, organizationId: app.organizationId! },
  });
}

const pr655FinalDir = '/cursor/stores/self/artifacts/screenshots/pr655-final';
const artifactScreenshotDir = '/opt/cursor/artifacts/screenshots';

async function expectTileNamesWrapOnWordBoundaries(
  page: import('@playwright/test').Page,
  root?: import('@playwright/test').Locator
) {
  const violations = root
    ? await root.evaluate((scope) => {
        const nodes = scope.querySelectorAll(
          '[data-testid="assignment-type-tile-name"]'
        );
        const issues: string[] = [];
        for (const node of nodes) {
          const el = node as HTMLElement;
          const text = el.textContent ?? '';
          const words = text.trim().split(/\s+/).filter(Boolean);
          const textNode = el.firstChild;
          if (!words.length || !textNode || textNode.nodeType !== Node.TEXT_NODE) {
            continue;
          }
          for (const word of words) {
            if (word.length < 2) continue;
            const start = text.indexOf(word);
            if (start < 0) continue;
            const range = document.createRange();
            range.setStart(textNode, start);
            range.setEnd(textNode, start + word.length);
            if (range.getClientRects().length > 1) {
              issues.push(`mid-word break: "${word}" in "${text}"`);
            }
          }
        }
        return issues;
      })
    : await page.evaluate(() => {
        const nodes = document.querySelectorAll(
          '[data-testid="assignment-type-tile-name"]'
        );
        const issues: string[] = [];
        for (const node of nodes) {
          const el = node as HTMLElement;
          const text = el.textContent ?? '';
          const words = text.trim().split(/\s+/).filter(Boolean);
          const textNode = el.firstChild;
          if (!words.length || !textNode || textNode.nodeType !== Node.TEXT_NODE) {
            continue;
          }
          for (const word of words) {
            if (word.length < 2) continue;
            const start = text.indexOf(word);
            if (start < 0) continue;
            const range = document.createRange();
            range.setStart(textNode, start);
            range.setEnd(textNode, start + word.length);
            if (range.getClientRects().length > 1) {
              issues.push(`mid-word break: "${word}" in "${text}"`);
            }
          }
        }
        return issues;
      });
  expect(violations).toEqual([]);
}

async function expectDashboardAssignmentTileNameMetaNoOverlap(
  page: import('@playwright/test').Page,
  root: import('@playwright/test').Locator
) {
  const violations = await root.evaluate(dashboardAssignmentTileOverlapIssues);
  expect(violations).toEqual([]);
}

async function expectPickerTileNameMetaNoOverlap(
  page: import('@playwright/test').Page,
  listbox: import('@playwright/test').Locator
) {
  const violations = await listbox.evaluate((scope) => {
    const issues: string[] = [];
    const names = scope.querySelectorAll(
      '[data-testid="assignment-type-tile-name"]'
    );
    for (const nameEl of names) {
      const meta = nameEl.parentElement?.querySelector(
        '[data-testid="assignment-type-tile-meta"]'
      ) as HTMLElement | null;
      if (!meta) continue;
      const a = nameEl.getBoundingClientRect();
      const b = meta.getBoundingClientRect();
      const pad = 0.5;
      const intersect =
        a.right > b.left + pad &&
        a.left < b.right - pad &&
        a.bottom > b.top + pad &&
        a.top < b.bottom - pad;
      if (intersect) {
        issues.push(
          `overlap: "${nameEl.textContent ?? ''}" × "${meta.textContent ?? ''}"`
        );
      }
    }
    return issues;
  });
  expect(violations).toEqual([]);
}

async function capture(page: import('@playwright/test').Page, state: string) {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const filename = `${state}-impl.png`;
  const shotPath = path.join(shots, filename);
  await page.screenshot({
    path: shotPath,
    fullPage: true,
    animations: 'disabled',
  });
  try {
    fs.mkdirSync(pr655FinalDir, { recursive: true });
    fs.copyFileSync(shotPath, path.join(pr655FinalDir, `${state}.png`));
  } catch {
    /* Agent store may be read-only in some runners. */
  }
  try {
    fs.mkdirSync(artifactScreenshotDir, { recursive: true });
    fs.copyFileSync(shotPath, path.join(artifactScreenshotDir, `${state}.png`));
  } catch {
    /* Artifact dir may be unavailable in some runners. */
  }
}

/** Pending and approved free dashboards expose the seven entitled bundle kinds. */
/** Brian, Nov 28: pending tiles open the assignment homepage, not How It Works. */
async function openLockedEntitledHome(
  page: import('@playwright/test').Page,
  label: string
) {
  const tile = page
    .getByTestId('dashboard-assignment-tile')
    .filter({ hasText: new RegExp(label) });
  await tile.scrollIntoViewIfNeeded();
  const href = await tile.getAttribute('href');
  expect(href).toMatch(/\/app\/assignment-types\/[^/]+$/);
  await page.goto(href!);
}

async function clickLockedDashboardNewAssignmentTile(
  page: import('@playwright/test').Page,
  name: RegExp
) {
  const tile = page
    .getByTestId('free-assignment-tiles')
    .getByRole('link', { name });
  await tile.scrollIntoViewIfNeeded();
  const href = await tile.getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href!);
}

async function expectFreeDashboardAssignmentTiles(
  page: import('@playwright/test').Page,
  _options?: { teachingApproved?: boolean }
) {
  const tiles = page.getByTestId('free-assignment-tiles');
  // Pending teachers see the site-license tiles grayed out too (Brian, Nov 28).
  // This suite's catalog has Short Response, ACT Writing and both AP English
  // types, which share one card (Dec 2). The Thesis-Driven Essay is open now.
  await expect(tiles.getByTestId('site-license-locked-assignment-tile')).toHaveCount(3);
  await expect(tiles.getByTestId('site-license-locked-assignment-tile')).toHaveCount(4);
  const tileNames = await tiles
    .getByTestId('dashboard-assignment-tile')
    .getByTestId('assignment-type-tile-name')
    .allTextContents();
  expect(tileNames).toEqual([...FREE_CLASSROOM_BUNDLE_TILE_LABELS]);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await seedSiteLicenseLockedCatalogForE2E(prisma);
});

test.beforeEach(async () => {
  await prisma.organization.upsert({
    where: { id: 'default-org' },
    create: {
      id: 'default-org',
      name: 'Local onboarding placeholder',
      plan: 'FREE_CLASSROOM',
    },
    update: { plan: 'FREE_CLASSROOM' },
  });
  await flag(true);
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('yawp-dev-panel'));
});

test.afterAll(async () => {
  await flag(false);
  const applications = await prisma.freeTierApplication.findMany({
    where: { id: { in: apps } },
    select: { organizationId: true },
  });
  const orgIds = applications.flatMap((app) =>
    app.organizationId ? [app.organizationId] : []
  );
  await prisma.freeTierApplication.deleteMany({ where: { id: { in: apps } } });
  await prisma.class.deleteMany({
    where: { school: { organizationId: { in: orgIds } } },
  });
  await prisma.orgMembership.deleteMany({
    where: { organizationId: { in: orgIds } },
  });
  await prisma.school.deleteMany({ where: { organizationId: { in: orgIds } } });
  await prisma.organizationAssignmentType.deleteMany({
    where: { organizationId: { in: orgIds } },
  });
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.session.deleteMany({ where: { userId: { in: users } } });
  await prisma.orgMembership.deleteMany({ where: { userId: { in: users } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

for (const width of [390, 1440]) {
  test(`waiting teacher explores the real app in locked mode at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { user, app } = await fixture('11', 'SENT');
    await provisionPendingClassroom(app.id, user.id!);
    await login(page, user.email!);
    await page.goto('/app/free-tier/pending');
    await expect(page).toHaveURL(/\/app\/free-tier\/pending$/);
    await expect(page.getByText(/Sent to Dr\. Patel on/)).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: /Not the right person\?|Send to another administrator/,
      })
    ).toBeVisible();
    await capture(page, `waiting-${width}`);
    const exploreLink = page.getByRole('link', { name: 'Explore my classroom' });
    await expect(exploreLink).toHaveAttribute('href', '/app/free-tier/preview');
    await exploreLink.click();
    await expectLockedAppHome(page);
    await expect(page).not.toHaveURL(/free-tier\/preview/);
    await expect(
      page.getByRole('heading', { name: /Look around while you wait/i })
    ).toHaveCount(0);
    await expect(page.locator('[data-tour="preview-content-nav"]')).toHaveCount(
      0
    );
    await expect(
      page.getByRole('heading', { name: 'New assignment' })
    ).toHaveCount(0);
    await expectLockedPendingDashboardCard(page);
    await capture(page, `locked-app-before-${width}`);
    await expectFreeDashboardAssignmentTiles(page);
    await expectDashboardAssignmentTileNameMetaNoOverlap(
      page,
      page.getByTestId('free-assignment-tiles')
    );
    await expectTileNamesWrapOnWordBoundaries(
      page,
      page.getByTestId('free-assignment-tiles')
    );
    // Six free tiles and five grayed-out site-license tiles.
    await expect(
      page.getByTestId('free-assignment-tiles').locator('img')
    ).toHaveCount(11);
    await expect(page.getByTestId('free-account-checklist')).toHaveCount(0);
    await expect(page.getByTestId('teacher-grading-grid')).toHaveCount(0);
    await expect(page.getByTestId('preview-assignment-creation-disabled')).toHaveCount(
      0
    );
    if (width === 390) {
      await capture(page, 'dashboard-pending-390');
    }
    if (width === 1440) {
      await capture(page, 'dashboard-pending-1440');
    }
    await openLockedEntitledHome(page, 'Class Starter');
    await expect(page).toHaveURL(/\/app\/assignment-types\/[^/]+$/);
    // The homepage, locked: the tour and See how it works, nothing to create.
    // (How to Teach It comes with the landing-v2 flag, which this run leaves off;
    // its lock is covered by the route and component unit tests.)
    await expect(page.getByRole('link', { name: /See how it works/i })).toBeVisible();
    if (width === 1440) {
      await capture(page, 'locked-class-starter-home-1440');
    }
    // Tile names use non-breaking hyphens (\u2011).
    for (const label of [
      'Exit Ticket',
      '5[\u2011-]Paragraph Essay',
      'C[\u2011-]E[\u2011-]R|CER Paragraph',
    ]) {
      await page.goto('/app');
      await openLockedEntitledHome(page, label);
      await expect(page).toHaveURL(/\/app\/assignment-types\/[^/]+$/);
    }
    await page.goto('/app');
    await clickLockedDashboardNewAssignmentTile(
      page,
      /New Thesis Builder assignment/i
    );
    await expect(page).toHaveURL(/\/app\/assignment-types\/[^/]+$/);
    await page.getByRole('link', { name: /See how it works/i }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(page.getByTestId('guide-overview-video')).toHaveCount(0);
    await page.goto('/app/reporter');
    await expect(
      page.getByRole('heading', { name: 'Unlocks after approval' })
    ).toBeVisible();
    await expect(page.locator('[data-testid="usage-nav-collapsed-link-reporter-locked"]')).toHaveCount(
      0
    );
    if (width === 1440) {
      await capture(page, 'locked-reporter-unlocks-card-1440');
    }
    await lessonPlannerFlag(true);
    try {
      await page.goto('/app/lesson-planner');
      await expect(
        page.getByRole('textbox', { name: 'Message the Lesson Planner' })
      ).toBeVisible();
    } finally {
      await lessonPlannerFlag(false);
    }
    if (width === 1440) {
      await capture(page, 'locked-lesson-planner-pending-1440');
    }
    // The planner page has no "Back to dashboard" link. Return home directly.
    await page.goto('/app');
    await expectLockedAppHome(page);
    await expect(page.getByTestId('preview-assignment-creation-disabled')).toHaveCount(
      0
    );
    if (width === 390) {
      await expectLockedPendingDashboardCard(page);
      await expect(
        page
          .locator(
            '.locked-home-pending-banner [data-testid="locked-dashboard-pending-card"], .locked-home-rail-mobile:visible [data-testid="locked-dashboard-pending-card"], .locked-home-rail-desktop:visible [data-testid="locked-dashboard-pending-card"]'
          )
          .first()
      ).not.toContainText('...');
    }
    const before = await prisma.assignment.count();
    for (const path of [
      '/api/assignments/create',
      '/api/domain/reporter',
      '/api/domain/lesson-planner/packet',
      '/app/organization/students',
    ]) {
      const response = await page.request.post(path, {
        form: { intent: 'create' },
        maxRedirects: 0,
      });
      expect(response.status(), path).toBe(403);
    }
    const plannerResponse = await page.request.post(
      '/api/domain/lesson-planner',
      {
        form: { message: 'Outline a lesson on thesis statements' },
        maxRedirects: 0,
      }
    );
    expect(plannerResponse.status()).not.toBe(403);
    expect(await prisma.assignment.count()).toBe(before);
    if (width === 1440) {
      await demoFeedbackFlag(true);
    }
    await prisma.freeTierApplication.update({
      where: { id: app.id },
      data: { status: 'APPROVED' },
    });
    await page.reload();
    await expectNoLockedPendingDashboardCard(page);
    await expect(page.getByTestId('teaching-access-approval-toast')).toBeVisible();
    await expectFreeDashboardAssignmentTiles(page, { teachingApproved: true });
    await expectDashboardAssignmentTileNameMetaNoOverlap(
      page,
      page.getByTestId('free-assignment-tiles')
    );
    await expectTileNamesWrapOnWordBoundaries(
      page,
      page.getByTestId('free-assignment-tiles')
    );
    await expect(
      page.getByTestId('free-assignment-tiles').locator('img')
    ).toHaveCount(11);
    if (width === 390) {
      await capture(page, 'dashboard-approved-390');
    }
    if (width === 1440) {
      await expectGiveFeedbackAccessible(page);
      await capture(page, 'approval-toast-above-feedback-1440');
    }
    await page.reload();
    await expect(page.getByTestId('teaching-access-approval-toast')).toHaveCount(0);
    const openStarter = page.getByRole('link', {
      name: /Open Class Starter assignment type/i,
    });
    const starterHome = await openStarter.getAttribute('href');
    expect(starterHome).toMatch(/assignment-types/);
    await page.goto(starterHome!);
    await expect(page).toHaveURL(/\/app\/assignment-types\/[^/]+$/);
    await expect(page).not.toHaveURL(/\/how-it-works$/);
    const seeHowItWorks = page.getByRole('link', { name: /See how it works/i });
    await expect(seeHowItWorks).toBeVisible();
    await seeHowItWorks.click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    if (width === 1440) {
      await capture(page, 'approved-class-starter-see-how-it-works-1440');
    }
    await page.goto('/app/assignments');
    await expect(page.getByRole('heading', { name: 'My Assignments', exact: true })).toBeVisible();
    await capture(page, `approved-assignments-${width}`);
  });
}

test('explore stays on pending when classroom is not provisioned yet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await login(page, user.email!);
  await page.goto('/app/free-tier/pending');
  await expect(
    page.getByRole('link', { name: 'Explore my classroom' })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Explore my classroom' }).click();
  await expectLockedAppHome(page);
  await expectLockedPendingDashboardCard(page);
  const updated = await prisma.freeTierApplication.findUniqueOrThrow({
    where: { id: app.id },
    select: { organizationId: true },
  });
  expect(updated.organizationId).toBeTruthy();
});

test('explore shows with a stale default-org membership cookie', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const defaultMembership = await prisma.orgMembership.create({
    data: {
      userId: user.id!,
      organizationId: 'default-org',
      role: 'TEACHER',
    },
    select: { id: true },
  });
  await login(page, user.email!);
  await page.request.post('/api/membership-id', {
    form: { membershipId: defaultMembership.id },
  });
  await page.goto('/app/free-tier/pending');
  await expect(
    page.getByRole('link', { name: 'Explore my classroom' })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Explore my classroom' }).click();
  await expectLockedAppHome(page);
  await expectLockedPendingDashboardCard(page);
});

test('stale tab blocked POST shows approval required toast without changing page state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  await login(page, user.email!);
  await page.goto('/app/free-tier/pending');
  await page.getByRole('link', { name: 'Explore my classroom' }).click();
  await prisma.freeTierApplication.update({
    where: { id: app.id },
    data: { status: 'APPROVED' },
  });
  await expect
    .poll(async () => {
      const row = await prisma.freeTierApplication.findUnique({
        where: { id: app.id },
        select: { status: true },
      });
      return row?.status;
    })
    .toBe('APPROVED');
  await page.goto('/app');
  await expectNoLockedPendingDashboardCard(page);
  await expect(page.getByTestId('teaching-access-approval-toast')).toBeVisible({
    timeout: 30_000,
  });
  await prisma.freeTierApplication.update({
    where: { id: app.id },
    data: { status: 'SENT' },
  });
  await expect
    .poll(async () => {
      const row = await prisma.freeTierApplication.findUnique({
        where: { id: app.id },
        select: { status: true },
      });
      return row?.status;
    })
    .toBe('SENT');
  const blocked = await page.evaluate(async () => {
    const body = new FormData();
    body.set('intent', 'create');
    const response = await fetch('/api/assignments/create', {
      method: 'POST',
      body,
    });
    const payload = await response.json().catch(() => null);
    return { status: response.status, payload };
  });
  expect(blocked.status).toBe(403);
  expect(blocked.payload?.error).toBe('approval_required');
});

test('legacy public enrollment cannot bypass pending approval', async ({ page }) => {
  const { app, user } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const org = await prisma.freeTierApplication.findUniqueOrThrow({
    where: { id: app.id },
    select: { organizationId: true },
  });
  const school = await prisma.school.create({
    data: {
      name: 'Local invitation',
      code: crypto.randomUUID(),
      organizationId: org.organizationId!,
    },
  });
  const klass = await prisma.class.create({
    data: { schoolId: school.id, code: crypto.randomUUID() },
  });
  const email = `legacy-${crypto.randomUUID()}@example.test`;
  const storage = createCookieSessionStorage({
    cookie: {
      name: 'en_invitation',
      secrets: process.env.SESSION_SECRET!.split(','),
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
    },
  });
  const invitation = await storage.getSession();
  invitation.set('email', email);
  invitation.set('klassId', klass.id);
  await page.context().addCookies([
    {
      name: 'en_invitation',
      value: (await storage.commitSession(invitation)).split(';')[0]!.slice(
        'en_invitation='.length
      ),
      url: `http://localhost:${process.env.CLASS_STEP_PORT}`,
    },
  ]);
  const response = await page.request.post('/auth/inv/onboard-student', {
    form: {
      name: 'Legacy Student',
      classId: klass.id,
      password: 'password1234',
      confirmPassword: 'password1234',
    },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(403);
});

async function exploreLockedApp(page: import('@playwright/test').Page, userEmail: string) {
  await login(page, userEmail);
  await page.goto('/app/free-tier/pending');
  await page.getByRole('link', { name: 'Explore my classroom' }).click();
  await expectLockedAppHome(page);
  await expectLockedPendingDashboardCard(page);
}

async function expectRouteOmitsTeachingSecrets(
  page: import('@playwright/test').Page,
  path: string,
  routeId: string,
  classId: string,
  secrets: { code: string; joinToken: string | null }
) {
  const ssr = await page.request.get(path);
  expect(ssr.status()).toBe(200);
  const ssrText = await ssr.text();
  expect(ssrText).not.toContain(secrets.code);
  if (secrets.joinToken) {
    expect(ssrText).not.toContain(secrets.joinToken);
  }
  expect(ssrText).toContain(classId);

  const data = await page.request.get(`${path}.data?_routes=${routeId}`);
  expect(data.status()).toBe(200);
  const dataText = await data.text();
  expect(dataText).not.toContain(secrets.code);
  if (secrets.joinToken) {
    expect(dataText).not.toContain(secrets.joinToken);
  }
  expect(dataText).toContain(classId);
}

test('pending teacher /app HTML and loader data omit the real class code', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const klass = await prisma.class.findFirstOrThrow({
    where: {
      teachers: { some: { user: { id: user.id } } },
    },
    select: { id: true, code: true },
  });
  await exploreLockedApp(page, user.email!);
  const appSsr = await page.request.get('/app');
  expect(appSsr.status()).toBe(200);
  expect(await appSsr.text()).not.toContain(klass.code);
  const appData = await page.request.get(
    '/app.data?_routes=routes/app._index'
  );
  expect(appData.status()).toBe(200);
  expect(await appData.text()).not.toContain(klass.code);
  let html = await page.content();
  expect(html).not.toContain(klass.code);
  await page.goto('/app/my-classes');
  html = await page.content();
  expect(html).not.toContain(klass.code);
  await page.goto(`/app/my-classes/${klass.id}?tab=students`);
  html = await page.content();
  expect(html).not.toContain(klass.code);
});

test('pending org owner organization pages omit class code and join token', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const joinToken = `e2e-locked-preview-join-${crypto.randomUUID()}`;
  const klass = await prisma.class.findFirstOrThrow({
    where: {
      teachers: { some: { user: { id: user.id } } },
    },
    select: { id: true, code: true, schoolId: true, studentJoinToken: true },
  });
  await prisma.class.update({
    where: { id: klass.id },
    data: { studentJoinToken: joinToken },
  });
  const secrets = { code: klass.code, joinToken };
  await exploreLockedApp(page, user.email!);
  await expectRouteOmitsTeachingSecrets(
    page,
    '/app/organization/classes',
    'routes/app.organization.classes',
    klass.id,
    secrets
  );
  await expectRouteOmitsTeachingSecrets(
    page,
    '/app/organization/students',
    'routes/app.organization.students',
    klass.id,
    secrets
  );
  await expectRouteOmitsTeachingSecrets(
    page,
    `/app/organizations/schools/${klass.schoolId}`,
    'routes/app.organizations.schools.$schoolId',
    klass.id,
    secrets
  );
});

test('approved teacher sees the real class code on the dashboard card', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  await prisma.freeTierApplication.update({
    where: { id: app.id },
    data: { status: 'APPROVED' },
  });
  const klass = await prisma.class.findFirstOrThrow({
    where: {
      teachers: { some: { user: { id: user.id } } },
    },
    select: { id: true, code: true },
  });
  await login(page, user.email!);
  await page.goto(`/app/my-classes/${klass.id}`);
  const trigger = page.getByTestId('class-code-trigger');
  await expect(trigger).toContainText(klass.code);
});

async function guidedToursFlag(enabled: boolean) {
  const name = 'feature_flag.guided-tours';
  await prisma.setting.upsert({
    where: { name },
    create: { name, value: String(enabled), valueType: 'boolean' },
    update: { value: String(enabled) },
  });
}

async function tourRows(userId: string) {
  return prisma.userTour.findMany({
    where: { userId },
    select: { tourId: true, status: true },
  });
}

for (const width of [390, 1440]) {
  test(`waiting teacher gets a short dashboard tour they can finish at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await guidedToursFlag(true);
    try {
      const { user, app } = await fixture('11', 'SENT');
      await provisionPendingClassroom(app.id, user.id!);
      await login(page, user.email!);
      await page.goto('/app');
      await expectLockedAppHome(page);

      const welcome = page.getByRole('dialog', { name: /Welcome to Yawp!/i });
      await expect(welcome).toBeVisible();
      await expect(welcome).toContainText(/approv/i);
      await capture(page, `waiting-tour-welcome-${width}`);
      const assignmentsTourTarget = page
        .locator('.locked-home-main')
        .locator('[data-tour="dashboard-assignments"]');
      // Welcome card is open; at wide viewports Playwright can treat dashboard
      // targets as non-visible until the tour scrolls them into view.
      for (const target of ['dashboard-classes', 'dashboard-assignments'] as const) {
        await page
          .locator('.locked-home-main')
          .locator(`[data-tour="${target}"]`)
          .scrollIntoViewIfNeeded();
      }
      if (width === 1440) {
        await page
          .locator('[data-tour="teaching-access-banner"]')
          .first()
          .scrollIntoViewIfNeeded();
      }
      await welcome.getByRole('button', { name: 'Take a tour' }).click();

      const step = page.getByTestId('guided-tour-step');
      await expect(step).toContainText(/Step 1 of \d+/);
      const waitingTourStepCount = Number(
        (await step.textContent())?.match(/Step 1 of (\d+)/)?.[1] ?? 1
      );
      expect(waitingTourStepCount).toBeGreaterThanOrEqual(2);
      await expect(page.locator('[data-tour="dashboard-classes"]')).toHaveAttribute(
        'data-tour-active',
        'true'
      );
      await step.getByRole('button', { name: 'Next' }).click();
      await expect(step).toContainText(`Step 2 of ${waitingTourStepCount}`);
      await expect(assignmentsTourTarget).toHaveAttribute(
        'data-tour-active',
        'true'
      );
      await expect(step).toContainText(/approv/i);
      await capture(page, `waiting-tour-tiles-${width}`);
      for (let index = 2; index < waitingTourStepCount; index += 1) {
        await step.getByRole('button', { name: 'Next' }).click();
        await expect(step).toContainText(
          `Step ${index + 1} of ${waitingTourStepCount}`
        );
      }
      const banner = page.locator(
        '[data-tour="teaching-access-banner"][data-tour-active="true"]'
      );
      if ((await banner.count()) > 0) {
        await expect(banner).toBeVisible();
        await capture(page, `waiting-tour-banner-${width}`);
      }
      await step.getByRole('button', { name: 'Finish' }).click();
      await expect(step).toBeHidden();

      // Saved as the waiting tour, the one tour a waiting teacher may record.
      await expect.poll(() => tourRows(user.id)).toEqual([
        { tourId: 'waiting-preview', status: 'completed' },
      ]);
      await page.reload();
      await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);

      // Other pages have no tour, and nothing that would be refused is offered.
      await page.goto('/app/my-classes');
      await page.waitForTimeout(600);
      await expect(page.getByTestId('guided-tour-welcome')).toHaveCount(0);
      if (width === 1440) {
        await page.getByRole('button', { name: 'Settings' }).click();
        await expect(
          page.getByRole('button', { name: 'Restart all tours' })
        ).toHaveCount(0);
        await page.keyboard.press('Escape');
      }

      // Approval opens the full dashboard tour, now with grading.
      await prisma.freeTierApplication.update({
        where: { id: app.id },
        data: { status: 'APPROVED' },
      });
      await page.goto('/app');
      const approved = page.getByRole('dialog', { name: /Welcome to Yawp!/i });
      await expect(approved).toBeVisible();
      await approved.getByRole('button', { name: 'Take a tour' }).click();
      await expect(step).toContainText(/Step 1 of [3-9]/);
    } finally {
      await guidedToursFlag(false);
    }
  });
}

test('locked class surfaces hide the real class code and lock invite controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const klass = await prisma.class.findFirstOrThrow({
    where: {
      teachers: { some: { user: { id: user.id } } },
    },
    select: { id: true, code: true },
  });
  await exploreLockedApp(page, user.email!);
  await page.goto('/app/my-classes');
  await expect(page.getByTestId('my-classes-class-options')).toBeVisible();
  await page.goto(`/app/my-classes/${klass.id}?tab=students`);
  await expect(page.getByTestId('class-code-masked')).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain(klass.code);
  await expect(page.getByTestId('class-detail-add-students')).toHaveCount(0);
  const lockedInvite = page.getByRole('button', { name: 'Add Student' });
  await expect(lockedInvite).toBeVisible();
  await lockedInvite.hover();
  await page.waitForTimeout(350);
  await expect(
    page.getByRole('tooltip', {
      name: /Unlocks once your administrator approves/,
    })
  ).toBeVisible();
});

test('locked assignments tab blocks send and create until approval', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  const klass = await prisma.class.findFirstOrThrow({
    where: { teachers: { some: { user: { id: user.id } } } },
    select: { id: true, school: { select: { organizationId: true } } },
  });
  await exploreLockedApp(page, user.email!);
  await page.goto(`/app/my-classes/${klass.id}?tab=assignments`);
  await openClassAssignmentsTab(page);
  const create = page.getByRole('button', { name: 'New Assignment' });
  await expect(create).toBeVisible();
  // Desktop Chrome keeps a fine pointer, so the tooltip opens on hover.
  // A tap still opens it when the pointer is coarse.
  await create.hover();
  await create.click({ force: true });
  await expect(
    page.getByRole('tooltip', {
      name: /Creating assignments is turned off in this preview/i,
    })
  ).toBeVisible({ timeout: 15_000 });
});

test('full-page assignment form keeps draft when create stays teaching-locked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { user, app } = await fixture('11', 'SENT');
  await provisionPendingClassroom(app.id, user.id!);
  await exploreLockedApp(page, user.email!);
  await page.goto('/app/assignments/new');
  await expectNewAssignmentBuilderPage(page);
  await page.locator('#abv3-title').fill('Community Gardens — Prewriting');
  await page.locator('#abv3-prompt').fill('Pick one community garden in your town.');
  const create = page.getByRole('button', { name: 'Create assignment' });
  await expect(create).toBeEnabled({ timeout: 15_000 });
  await create.click();
  await expect(page.getByTestId('teaching-approval-required-alert')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.locator('#abv3-title')).toHaveValue('Community Gardens — Prewriting');
  await expect(page.locator('#abv3-prompt')).toHaveValue(
    'Pick one community garden in your town.'
  );
});

test('flag OFF keeps the waiting page and does not expose the in-app lock', async ({
  page,
}) => {
  const { user } = await fixture('11', 'SENT');
  await prisma.orgMembership.create({
    data: {
      userId: user.id,
      organizationId: 'default-org',
      role: 'TEACHER',
    },
  });
  await flag(false);
  await login(page, user.email!);
  await page.goto('/app/free-tier/pending');
  await expect(page).toHaveURL(/free-tier\/pending/);
  await expectNoLockedPendingDashboardCard(page);
  await expect(page.getByTestId('free-assignment-tiles')).toHaveCount(0);
});
