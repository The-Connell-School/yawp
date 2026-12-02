import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';

test.describe('Admin email audit log', () => {
  test('super admin sees a row after password reset email', async ({ page, signIn }) => {
    const prisma = createE2EPrismaClient();
  const before = await prisma.emailLog.count({
      where: { kind: { not: null } },
    });

    await page.goto('/auth/inv/forgot-password');
    await page.getByLabel(/email/i).fill('superadmin.e2e@yawp.test');
    await page.getByRole('button', { name: /reset|send|continue/i }).click();

    await expect
      .poll(async () => prisma.emailLog.count(), { timeout: 20_000 })
      .toBeGreaterThan(before);

    await signIn('superadmin.e2e@yawp.test', 'admin-e2e-password');
    await page.goto('/app/admin/email-log');
    await expect(page.getByRole('heading', { name: 'Email audit log' })).toBeVisible();
    await expect(page.getByTestId('email-log-table')).toBeVisible();
    await expect(page.getByText('superadmin.e2e@yawp.test')).toBeVisible();
  });

  test('non-super-admin is denied', async ({ page, signIn }) => {
    await signIn('admin.e2e@yawp.test', 'admin-e2e-password');
    const response = await page.goto('/app/admin/email-log');
    expect(response?.status()).toBe(403);
  });
});