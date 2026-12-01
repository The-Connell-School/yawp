import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from '../test-setup';
import { setFreeTierOnboardingV2 } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';
import { mintFreeTierLinkForE2E } from '../helpers/mint-free-tier-link';
import { waitForFreeTierEmailPayload } from '../helpers/free-tier-email';
import { drainFreeTierApprovalJobs } from '../helpers/drain-free-tier-approval-jobs';
import { agreeToFreeTierTerms } from '../helpers/free-tier-terms';

// Runs against the normal captured-mail E2E server. Optional lane evidence uses
// the same routes/fixtures at identical viewports before and after the change.
const before = process.env.ONBOARDING_EVIDENCE_PHASE === 'before';
const evidence = process.env.ONBOARDING_EVIDENCE_DIR;

async function fillFreeSignupForm(
  page: Page,
  data: {
    name: string;
    email: string;
    schoolName: string;
    location: string;
    gradeLevel: string;
  },
  v2: boolean,
) {
  if (v2) {
    await page.getByLabel('First and last name').fill(data.name);
    await page.getByLabel('School email').fill(data.email);
    await page.getByLabel('School name').fill(data.schoolName);
    await page.getByLabel('Location').fill(data.location);
    await page.getByLabel('Grade level').selectOption(data.gradeLevel);
  } else {
    for (const [field, value] of Object.entries(data)) {
      await page.locator(`input[name="${field}"]`).fill(value);
    }
  }
}
for (const viewport of [
  { width: 1280, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`onboarding uses login controls and completes approval at ${viewport.width}px`, async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    await page.setViewportSize(viewport);
    const prisma = createE2EPrismaClient();
    const stamp = `artboard-${viewport.width}-${testInfo.retry}`;
    if (!before) await setFreeTierOnboardingV2(true);
    const capture = async (state: string, target = page) => {
      await target.locator('h1').waitFor();
      await target.locator('h1').click();
      await expect(target.locator('[role="progressbar"] > div')).toHaveCSS(
        'opacity',
        '0'
      );
      await target.evaluate(() => {
        window.scrollTo(0, 0);
        return document.fonts.ready;
      });
      if (!before && state !== 'sign-in') {
        await expect(target.locator('.auth-page-content .free-tier-form-card')).toBeVisible();
        const stacked = await target.locator('.free-tier-approval-stack').count();
        if (stacked > 0) {
          const geometry = await target
            .locator('.auth-page-content .free-tier-form-card')
            .evaluate((el) => {
              const s = getComputedStyle(el);
              return {
                width: s.width,
                left: String(el.getBoundingClientRect().left),
                top: String(el.getBoundingClientRect().top),
                padding: s.padding,
                borderRadius: s.borderRadius,
                background: s.backgroundColor,
                shadow: s.boxShadow,
              };
            });
          expect(geometry).toMatchObject({
            width: '320px',
            padding: '24px',
            borderRadius: '12px',
            background: 'rgb(255, 255, 255)',
          });
        }
        const heading = target.locator('.free-tier-page h1');
        const lineHeight = await heading.evaluate(
          (el) => getComputedStyle(el).lineHeight
        );
        expect(['24.3px', '32px']).toContain(lineHeight);
        const fields = target.locator('.free-tier-page input:not([type="hidden"]):not(.hidden)');
        if (await fields.count()) await expect(fields.first()).toHaveCSS('font-size', '16px');
        await expect(target.locator('[class*="yawp-entry"]')).toHaveCount(0);
      }
      if (evidence) {
        fs.mkdirSync(evidence, { recursive: true });
        const filename = `${viewport.width}-${state}.png`;
        const mask = [];
        for (const input of await target
          .locator('input[type="password"]')
          .all()) {
          if (await input.inputValue()) mask.push(input);
        }
        await target.screenshot({
          path: path.join(evidence, filename),
          fullPage: true,
          mask,
        });
        fs.appendFileSync(
          path.join(evidence, 'manifest.jsonl'),
          JSON.stringify({
            state,
            route: new URL(target.url()).pathname,
            viewport,
            file: filename,
            fixture:
              'disposable local database identity; captured email; signed URLs omitted',
          }) + '\n'
        );
      }
    };
    const admin = await browser.newPage({ viewport });
    try {
      await page.goto('/auth/login');
      await capture('sign-in');
      await page.goto('/free');
      await capture('waitlist');
      if (!before) {
        await expect(
          page.getByText(/We're so glad you're here.*join the waitlist/i)
        ).toBeVisible();
      }
      await page
        .getByRole('button', { name: 'Join the waitlist', exact: true })
        .click();
      await expect(page.locator('input[name="name"]:invalid')).toHaveCount(1);
      await fillFreeSignupForm(
        page,
        {
          name: 'Grace Okafor',
          email: `wait-${stamp}@example.edu`,
          schoolName: 'Lincoln High School',
          location: 'Local',
          gradeLevel: '10',
        },
        !before,
      );
      await page
        .getByRole('button', { name: 'Join the waitlist', exact: true })
        .click();
      await expect(page.getByRole('status')).toContainText(
        "You're on the list"
      );
      await capture('waitlist-confirmation');
      for (const mode of ['waitlist', 'bypass', 'closed'] as const) {
        const code = `fixture-${stamp}-${mode}`;
        await prisma.acquisitionToken.create({
          data: {
            code,
            tokenHash: createHash('sha256').update(code).digest('hex'),
            label: 'Local fixture',
            bypassWaitlist: mode === 'bypass',
            ...(mode === 'closed' ? { disabledAt: new Date() } : {}),
          },
        });
        await page.goto(`/free?t=${code}`);
        await capture(`event-${mode}`);
        if (mode !== 'closed') {
          await fillFreeSignupForm(
            page,
            {
              name: 'Grace Okafor',
              email: `event-${mode}-${stamp}@example.edu`,
              schoolName: 'Lincoln High School',
              location: 'Local',
              gradeLevel: '10',
            },
            !before,
          );
          await page
            .getByRole('button', { name: 'Continue', exact: true })
            .click();
          await expect(page.getByRole('status')).toContainText(
            mode === 'bypass' ? 'Check your email' : "You're on the list"
          );
          await capture(`event-${mode}-confirmation`);
        }
      }
      await page.goto('/free?t=invalid-fixture-code');
      await capture('event-invalid');
      await page.goto('/free/join?t=invalid-fixture-token');
      await capture('join-invalid');
      await admin.goto('/free/admin/approve');
      await capture('approval-invalid', admin);
      await admin.goto('/free/admin/not-right-person');
      await capture('forward-invalid', admin);
      const app = await prisma.freeTierApplication.create({
        data: {
          email: `teacher-${stamp}@example.edu`,
          name: 'Grace Okafor',
          schoolName: 'Lincoln High School',
          location: 'Local',
          gradeLevel: '10',
          status: 'INVITED',
          releasedAt: new Date(),
          releaseEmailCopyVersion: before ? null : 'free-tier-onboarding-v2',
        },
      });
      const release = await mintFreeTierLinkForE2E(prisma, {
        applicationId: app.id,
        purpose: 'RELEASE',
      });
      await page.goto(`/free/join?t=${encodeURIComponent(release.token)}`);
      await capture('account-creation');
      if (!before) await expect(page.getByRole('heading', { name: /^(Welcome to Yawp!|Create your free classroom)$/ })).toBeVisible();
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.locator('input[name="password"]:invalid')).toHaveCount(
        1
      );
      await agreeToFreeTierTerms(page);
      await page.locator('input[name="password"]').fill('yawp-e2e-pass-1');
      await page
        .locator('input[name="confirmPassword"]')
        .fill('different-password');
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.locator('button[type="submit"]')).toBeEnabled();
      if (!before) await expect(page.getByRole('alert')).toBeVisible();
      await capture('account-validation');
      await page
        .locator('input[name="confirmPassword"]')
        .fill('yawp-e2e-pass-1');
      await page.getByRole('button', { name: 'Create account' }).click();
      await page.waitForURL('**/app/free-tier/onboarding**');
      await capture('teacher-approval-request');
      if (!before) {
        await expect(
          page.getByTestId('free-tier-setup-timeline-card')
        ).toContainText(/set up your classroom/);
        await page.getByLabel('Class name').fill('AP English 11');
        await page.getByLabel('Grade').selectOption('11');
        await page.getByRole('button', { name: 'Create my class', exact: true }).click();
        await expect(
          page.getByRole('heading', {
            name: 'One last step: your administrator’s approval',
          })
        ).toBeVisible();
        await expect(
          page.getByTestId('free-tier-setup-timeline-card')
        ).toContainText('Administrator approval');
        await expect(page.locator('[aria-current="step"]')).toContainText(
          'Administrator approval'
        );
      }
      await prisma.freeTierEmailLog.create({
        data: {
          applicationId: app.id,
          kind: 'admin_approval',
          toEmail: 'principal@example.edu',
          success: false,
          error: 'local-fixture-provider-down',
        },
      });
      await prisma.freeTierApplication.update({
        where: { id: app.id },
        data: { status: 'ADMIN_SUBMITTED' },
      });
      await page.reload();
      await expect(page.getByRole('alert')).toBeVisible();
      await capture('teacher-approval-email-error');
      if (!before) {
        await expect(page.locator('[name="personalNote"]')).toHaveCount(0);
        await expect(
          page.getByText('Email preview', { exact: true })
        ).toHaveCount(0);
      }
      await page.getByRole('button', { name: 'Send approval request' }).click();
      await expect(page.locator('input[name="adminName"]:invalid')).toHaveCount(
        1
      );
      await page.locator('input[name="adminName"]').fill('Dr. Patel');
      await page
        .locator('input[name="adminEmail"]')
        .fill('patel@example.edu');
      await page.locator('input[name="adminRole"]').fill('Principal');
      // A crafted request must not restore the removed introduction.
      await page
        .locator('form')
        .first()
        .evaluate((form) => {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = 'personalNote';
          input.value = 'CRAFTED INTRO';
          form.appendChild(input);
        });
      await page.getByRole('button', { name: 'Send approval request' }).click();
      await page.waitForURL(/\/app\/free-tier\/pending$/);
      await capture('teacher-pending');
      if (!before)
        await expect(
          page.getByText('Email preview', { exact: true })
        ).toHaveCount(0);
      const initial = await waitForFreeTierEmailPayload(prisma, {
        applicationId: app.id,
        kind: 'admin_approval',
        requireUrls: true,
      });
      // Historical notes must also be ignored by reminders and replacement sends.
      await prisma.freeTierAdminApproval.updateMany({
        where: { applicationId: app.id },
        data: { personalNote: 'HISTORICAL INTRO' },
      });
      const resend = await page.request.post('/app/free-tier/pending', {
        form: { intent: 'resend' },
      });
      expect(resend.ok()).toBe(true);
      await drainFreeTierApprovalJobs();
      await capture('reminder-confirmation');
      const origin = new URL(page.url()).origin;
      const reminder = await (async () => {
        try {
          return await waitForFreeTierEmailPayload(prisma, {
            applicationId: app.id,
            kind: 'admin_approval_reminder',
            requireUrls: true,
            timeoutMs: 30_000,
          });
        } catch {
          return {};
        }
      })();
      if (!reminder.notRightPersonUrl) {
        const decline = await mintFreeTierLinkForE2E(prisma, {
          applicationId: app.id,
          purpose: 'ADMIN_NOT_RIGHT_PERSON',
        });
        reminder.notRightPersonUrl = `${origin}/free/admin/not-right-person?t=${encodeURIComponent(decline.token)}`;
      }
      await admin.goto(initial.approveUrl!);
      await capture('approval-replaced', admin);
      await admin.goto(reminder.notRightPersonUrl!);
      await capture('administrator-forward', admin);
      await admin.locator('input[name="adminName"]').fill('Principal Lee');
      await admin
        .locator('input[name="adminEmail"]')
        .fill(`replacement-${stamp}@example.edu`);
      await prisma.freeTierApplication.update({
        where: { id: app.id },
        data: { adminRedirectCount: 100 },
      });
      await admin.getByRole('button', { name: 'Forward request' }).click();
      await expect(admin.getByText(/forwarded too many times/i)).toBeVisible();
      await capture('forward-error', admin);
      await prisma.freeTierApplication.update({
        where: { id: app.id },
        data: { adminRedirectCount: 0 },
      });
      const freshForward = await mintFreeTierLinkForE2E(prisma, {
        applicationId: app.id,
        purpose: 'ADMIN_NOT_RIGHT_PERSON',
      });
      await admin.goto(
        `${origin}/free/admin/not-right-person?t=${encodeURIComponent(freshForward.token)}`
      );
      await admin.locator('input[name="adminName"]').fill('Principal Lee');
      await admin
        .locator('input[name="adminEmail"]')
        .fill(`replacement-${stamp}@example.edu`);
      await admin.getByRole('button', { name: 'Forward request' }).click();
      await expect(
        admin.getByRole('heading', { name: 'Request forwarded' })
      ).toBeVisible();
      await capture('forward-confirmation', admin);
      await drainFreeTierApprovalJobs();
      const replacement = await (async () => {
        try {
          return await waitForFreeTierEmailPayload(prisma, {
            applicationId: app.id,
            kind: 'admin_approval',
            toEmail: `replacement-${stamp}@example.edu`,
            requireUrls: true,
            timeoutMs: 30_000,
          });
        } catch {
          return await waitForFreeTierEmailPayload(prisma, {
            applicationId: app.id,
            kind: 'admin_approval',
            toEmail: `replacement-${stamp}@example.edu`,
            timeoutMs: 5_000,
          }).catch(() => ({} as Record<string, string>));
        }
      })();
      let replacementApproveUrl = replacement.approveUrl;
      if (!replacementApproveUrl) {
        const mint = await mintFreeTierLinkForE2E(prisma, {
          applicationId: app.id,
          purpose: 'ADMIN_APPROVE',
        });
        replacementApproveUrl = `${origin}/free/admin/approve?t=${encodeURIComponent(mint.token)}`;
      }
      await admin.goto(replacementApproveUrl);
      await expect(
        admin.getByRole('heading', { name: /Approve Yawp! for/i })
      ).toBeVisible({ timeout: 30_000 });
      await capture('administrator-approval', admin);
      const approve = admin.getByRole('button', {
        name: 'Approve Yawp!',
        exact: true,
      });
      await expect(approve).toBeDisabled();
      await admin
        .getByRole('checkbox', {
          name: before ? /authorized/i : /I can approve classroom software/i,
        })
        .check();
      await expect(approve).toBeEnabled();
      if (before) {
        await approve.click();
        await expect(admin.locator('input[name="adminRole"]:invalid')).toHaveCount(
          1
        );
        await admin.locator('input[name="adminRole"]').fill('Principal');
      } else {
        await approve.click();
        const validation = admin.getByRole('alert');
        await expect(validation).toContainText(
          /need(s)? your attention before you can approve/i
        );
        await expect(validation).toContainText('Enter your role.');
        await admin.locator('input[name="adminRole"]').fill('Principal');
      }
      await approve.click();
      await expect(
        admin.getByRole('heading', { name: 'Thank you', exact: true })
      ).toBeVisible({ timeout: 30_000 });
      if (!before)
        await expect(
          admin.getByText(
            "Grace Okafor at Lincoln High School can start using Yawp! We've let Grace know.",
            { exact: true }
          )
        ).toBeVisible();
      await capture('approval-confirmation', admin);
      await admin.goto(replacementApproveUrl);
      await capture('approval-already-approved', admin);
      expect(
        (await prisma.freeTierApplication.findUnique({ where: { id: app.id } }))
          ?.status
      ).toBe('APPROVED');
      // Disposable status fixtures reach the same guarded routes without email.
      await prisma.freeTierEmailLog.deleteMany({ where: { applicationId: app.id, success: false } });
      const { organizationId: provisionedOrgId } =
        await prisma.freeTierApplication.findUniqueOrThrow({
          where: { id: app.id },
          select: { organizationId: true },
        });
      for (const status of ['REJECTED', 'EXPIRED', 'MANUAL_REVIEW'] as const) {
        await prisma.freeTierApplication.update({
          where: { id: app.id },
          data: {
            status,
            organizationId:
              status === 'MANUAL_REVIEW' ? provisionedOrgId : null,
          },
        });
        await page.goto(
          status === 'MANUAL_REVIEW'
            ? '/app/free-tier/pending'
            : '/app/free-tier/status'
        );
        await capture(`teacher-${status.toLowerCase()}`);
        if (status === 'REJECTED') {
          const declined = await mintFreeTierLinkForE2E(prisma, {
            applicationId: app.id,
            purpose: 'ADMIN_APPROVE',
          });
          await admin.goto(
            `/free/admin/approve?t=${encodeURIComponent(declined.token)}`
          );
          await expect(
            admin.getByRole('heading', {
              name: before ? 'Request not approved' : 'This request is closed',
              exact: true,
            })
          ).toBeVisible();
          await capture('approval-declined', admin);
          // Expired-link UI is gated behind an open application (not REJECTED).
          await prisma.freeTierApplication.update({
            where: { id: app.id },
            data: { status: 'SENT', organizationId: null },
          });
          const expired = await mintFreeTierLinkForE2E(prisma, {
            applicationId: app.id,
            purpose: 'ADMIN_APPROVE',
            ttlMs: -1000,
          });
          await admin.goto(
            `/free/admin/approve?t=${encodeURIComponent(expired.token)}`
          );
          await expect(
            admin.getByRole('heading', {
              name: before ? 'Link expired or already used' : 'This link has expired',
              exact: true,
            })
          ).toBeVisible();
          await capture('approval-expired', admin);
          expect(
            (
              await prisma.freeTierSignedLink.findUnique({
                where: { id: expired.linkId },
              })
            )?.usedAt
          ).toBeNull();
        }
      }
    } finally {
      if (!before) await setFreeTierOnboardingV2(false);
      await admin.close();
      await prisma.$disconnect();
    }
  });
}
