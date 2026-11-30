import { test, expect } from '../test-setup';

/**
 * Brian, Nov 30: once a teacher releases a grade, the student should see it
 * from the dashboard and open the graded submission in one click, instead of
 * opening the class, then the document, then scrolling for the graded version.
 */
test.describe.serial('Student sees released grades from the dashboard', () => {
  test('Recently graded card opens the graded submission directly', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await signIn(e2eContext.userEmail, 'johndoe');
    await page.goto('/app');

    const section = page.getByTestId('student-recently-graded');
    await expect(section.getByText('Recently graded')).toBeVisible();

    const card = section.locator(
      `a[href^="/app/submissions/${e2eContext.gradeId}"]`
    );
    await expect(card).toBeVisible();
    await expect(card).toContainText(/Graded/);
    await expect(card).toContainText('See your grade and feedback');

    // Only released grades show up: the submitted-but-ungraded paper does not.
    await expect(
      section.getByTestId('student-recently-graded-card')
    ).toHaveCount(1);

    await card.click();
    await page.waitForURL(`**/app/submissions/${e2eContext.gradeId}**`, {
      timeout: 15000,
    });
    await expect(
      page.locator('nav').getByText('Graded', { exact: true })
    ).toBeVisible();
  });

  test('class Assignments tab marks the graded assignment and links to its feedback', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await signIn(e2eContext.userEmail, 'johndoe');
    await page.goto(`/app/my-classes/${e2eContext.classId}`);

    const gradedLink = page.getByTestId('student-assignment-graded-link');
    await expect(gradedLink.first()).toBeVisible();
    await expect(gradedLink.first()).toContainText('Graded');

    await gradedLink.first().click();
    await page.waitForURL(`**/app/submissions/${e2eContext.gradeId}**`, {
      timeout: 15000,
    });
  });
});
