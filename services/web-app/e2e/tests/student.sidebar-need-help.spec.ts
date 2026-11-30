import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { submitUnifiedLogin } from '../helpers/unified-login';

const STUDENT_EMAIL = 'jdoe@brock.software';
const STUDENT_PASSWORD = 'johndoe';

test.describe.serial('Student Need help? menu', () => {
  test('points to the teacher, hides the support email, and sends a problem report', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/auth/login');
    await submitUnifiedLogin(page, STUDENT_EMAIL, STUDENT_PASSWORD);
    await page.waitForURL('**/app**', { timeout: 15000 });

    await page.getByRole('button', { name: 'Need help?' }).click();
    const menu = page.getByTestId('app-nav-student-help-menu');
    await expect(menu).toContainText('Stuck?');
    await expect(menu).toContainText('Ask your teacher first.');
    await expect(page.getByText('support@yawp.school')).toHaveCount(0);
    await expect(page.getByTestId('app-nav-need-help-gmail')).toHaveCount(0);

    await page.getByRole('button', { name: 'Report a problem' }).click();
    const note = `E2E student report ${Date.now()}`;
    await page.getByLabel('What happened?').fill(note);
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByTestId('app-nav-student-help-sent')).toContainText(
      'Thanks, we got it.'
    );

    const prisma = createE2EPrismaClient();
    try {
      const saved = await prisma.testerFeedback.findFirst({
        where: { whatHappened: note },
        select: { whatIDid: true, url: true, user: { select: { email: true } } },
      });
      expect(saved?.user.email).toBe(STUDENT_EMAIL);
      expect(saved?.whatIDid).toBe('Student report from the Need help? menu');
      expect(saved?.url.startsWith('/app')).toBe(true);
    } finally {
      await prisma.$disconnect();
    }
  });
});
