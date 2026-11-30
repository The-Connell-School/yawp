import { test, expect } from '../test-setup';
import { expectNewAssignmentBuilderPage } from '../helpers/assignment-builder-v3-page';

test.describe.serial('Class Starter prompt library', () => {
  test('teacher gets the open-ended prompt library on Class Starter', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto(
      `/app/assignment-types/${e2eContext.classStarterAssignmentTypeId}`
    );

    await expect(
      page.getByRole('heading', { name: 'Class Starter', level: 1 })
    ).toBeVisible();
    // Class Starter has its own directions. Daily Pages keeps its own, so
    // seeing the Daily Pages heading here would mean the split did not land.
    await expect(
      page.getByRole('heading', { name: 'How Class Starter works' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'How Daily Pages works' })
    ).toHaveCount(0);

    await page.getByRole('button', { name: /Prompt Library/i }).click();
    await expect(page.getByPlaceholder('Search prompts')).toBeVisible();
    await page.getByPlaceholder('Search prompts').fill('captain of my destiny');
    await page.keyboard.press('Enter');

    const prompt = page.getByText(
      'I am the captain of my destiny. Agree or disagree and explain your rationale.'
    );
    await expect(prompt).toBeVisible();
    await prompt.click();

    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toHaveValue(
      'I am the captain of my destiny. Agree or disagree and explain your rationale.'
    );
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/app/assignment-types/${e2eContext.classStarterAssignmentTypeId}`)
    );
  });

  test('teacher can prefill an assignment from the prompt library without changing the default blank path', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto(`/app/assignment-types/${e2eContext.classStarterAssignmentTypeId}`);

    await expect(
      page.getByRole('heading', { name: 'Class Starter', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'How Class Starter works' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Prompt Library/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /Prompt Library/i }).click();
    await expect(page.getByPlaceholder('Search prompts')).toBeVisible();
    await page.getByPlaceholder('Search prompts').fill('captain of my destiny');
    await page.keyboard.press('Enter');

    const prompt = page.getByText(
      'I am the captain of my destiny. Agree or disagree and explain your rationale.'
    );
    await expect(prompt).toBeVisible();
    await prompt.click();

    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toHaveValue(
      'I am the captain of my destiny. Agree or disagree and explain your rationale.'
    );
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/app/assignment-types/${e2eContext.classStarterAssignmentTypeId}`)
    );

    await page.getByRole('button', { name: /^New/ }).click();
    await page.getByRole('menuitem', { name: 'Assignment' }).click();
    await expectNewAssignmentBuilderPage(page);
    await expect(page.locator('#abv3-prompt')).toHaveValue('');
  });

  test('student does not see teacher-only Class Starter prompt library', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.userEmail, 'johndoe');
    await page.goto(`/app/assignment-types/${e2eContext.classStarterAssignmentTypeId}`);

    await expect(
      page.getByRole('heading', { name: 'Class Starter', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'How Class Starter works' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Prompt Library/i })
    ).toHaveCount(0);
  });
});
