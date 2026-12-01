import { test, expect } from '../test-setup';
import { expectNewAssignmentBuilderPage } from '../helpers/assignment-builder-v3-page';

test.describe.serial('Thesis-Driven Essay prompt library', () => {
  test('teacher can prefill an assignment from the thesis prompt library without changing the default blank path', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto(
      `/app/assignment-types/${e2eContext.thesisEssayAssignmentTypeId}`
    );

    await expect(
      page.getByRole('heading', { name: 'The Thesis-Driven Essay', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', {
        name: 'How the Thesis-Driven Essay library works',
      })
    ).toBeVisible();
    await expect(
      page.getByText(/open-ended prompts that\s+let them write about what interests them/i)
    ).toBeVisible();

    // Modules and Prompt Library are both collapsible and start closed.
    await page.getByRole('button', { name: 'Modules' }).click();
    await expect(
      page.getByText(/Click on the modules to see the overview of the writing process/i)
    ).toBeVisible();

    await expect(
      page.getByRole('button', { name: /Prompt Library/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /Prompt Library/i }).click();
    await expect(page.getByPlaceholder('Search prompts')).toBeVisible();
    await page.getByPlaceholder('Search prompts').fill('Romeo and Juliet');
    await page.keyboard.press('Enter');

    const prompt = page.getByRole('heading', {
      name: 'Romeo and Juliet',
      level: 3,
    });
    await expect(prompt).toBeVisible();
    await prompt.click();

    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toHaveValue(
      /thesis-driven critical essay on Romeo and Juliet/
    );

    await expect(
      page.getByRole('button', { name: 'Create assignment' })
    ).toBeDisabled();
    await page.locator('#abv3-title').fill('Romeo and Juliet Essay');
    await expect(
      page.getByRole('button', { name: 'Create assignment' })
    ).toBeEnabled();

    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/app/assignment-types/${e2eContext.thesisEssayAssignmentTypeId}`)
    );

    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Assignment' }).click();
    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toHaveValue('');
  });

  test('student does not see the teacher-only thesis prompt library', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.userEmail, 'johndoe');
    await page.goto(
      `/app/assignment-types/${e2eContext.thesisEssayAssignmentTypeId}`
    );

    await expect(
      page.getByRole('heading', { name: 'The Thesis-Driven Essay', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', {
        name: 'How the Thesis-Driven Essay library works',
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Prompt Library/i })
    ).toHaveCount(0);
  });
});