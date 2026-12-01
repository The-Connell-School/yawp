import { test, expect } from '../test-setup';
import { submitUnifiedLogin } from '../helpers/unified-login';

const STUDENT_EMAIL = 'jdoe@brock.software';
const STUDENT_PASSWORD = 'johndoe';

test('Student Help menu points to the teacher and hides the support email', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/auth/login');
  await submitUnifiedLogin(page, STUDENT_EMAIL, STUDENT_PASSWORD);
  await page.waitForURL('**/app**', { timeout: 15000 });

  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const menu = page.getByTestId('app-nav-student-help-menu');
  await expect(menu).toContainText('Stuck?');
  await expect(menu).toContainText('Ask your teacher first.');
  await expect(page.getByText('support@yawp.school')).toHaveCount(0);
  await expect(page.getByTestId('app-nav-need-help-gmail')).toHaveCount(0);
  await expect(page.getByTestId('app-nav-need-help-copy')).toHaveCount(0);
});
