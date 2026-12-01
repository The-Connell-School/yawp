import { test, expect } from '../test-setup';
import { expectNewAssignmentBuilderPage } from '../helpers/assignment-builder-v3-page';

/**
 * Daily Pages "Paragraph type" and "Time students have to write" were removed
 * before release, along with their feature flag. The creation form offers
 * neither, exactly as every school has seen it.
 */
test.describe.serial('Daily Pages writing conditions removed', () => {
  test('Daily Pages offers neither paragraph type nor writing time', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto(
      `/app/assignment-types/${e2eContext.dailyPagesAssignmentTypeId}`
    );
    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Assignment' }).click();
    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toBeVisible();
    await expect(page.getByLabel('Paragraph type')).toHaveCount(0);
    await expect(page.getByLabel('Time students have to write')).toHaveCount(0);
  });
});
