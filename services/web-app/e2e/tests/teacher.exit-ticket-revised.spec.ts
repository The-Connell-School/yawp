import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setFeatureFlag } from '../feature-flags';

// Simplified exit ticket builder (Brian, 2026-11-24) behind `exit-ticket-grading-v2`,
// with the Reflection / Check Grading Assistants from PR #980. teacher.exit-ticket.spec.ts
// covers the flag-off quick builder.

const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const REFLECTION_TITLE = `Exit ticket: v2 reflection ${runId}`;
const CHECK_TITLE = `Exit ticket: v2 check ${runId}`;
const CHECK_QUESTION =
  'What does Nick Carraway mean when he says Gatsby sprang from his Platonic conception of himself?';
const CHECK_ANSWER =
  'Gatsby invented an ideal self rather than growing from his real past.';

async function openNewExitTicket(
  page: import('@playwright/test').Page,
  exitTicketAssignmentTypeId: string
) {
  await page.goto(`/app/assignment-types/${exitTicketAssignmentTypeId}`);
  await page.getByRole('button', { name: /^New/ }).click();
  await page.getByRole('menuitem', { name: 'Assignment' }).click();
  await expect(
    page.getByRole('heading', { name: 'New Assignment' })
  ).toBeVisible();
  await page.getByRole('checkbox', { name: /Grade 9th/ }).check();
}

async function assignmentIdFromSuccessPanel(
  page: import('@playwright/test').Page
) {
  const share = page.getByTestId('assignment-created-share-url');
  await expect(share).toBeVisible({ timeout: 15_000 });
  const url = await share.inputValue();
  const match = url.match(/\/assignments\/([^/?]+)/);
  expect(match?.[1], `Share URL did not include an assignment id: ${url}`).toBeTruthy();
  return match![1]!;
}

async function storedTicket(
  page: import('@playwright/test').Page,
  title: string
) {
  const assignmentId = await assignmentIdFromSuccessPanel(page);
  const prisma = createE2EPrismaClient();
  try {
    await expect
      .poll(
        async () =>
          prisma.assignment.findUnique({
            where: { id: assignmentId },
            select: { id: true, title: true },
          }),
        { timeout: 15_000 }
      )
      .toMatchObject({ id: assignmentId, title });

    return await prisma.assignment.findUniqueOrThrow({
      where: { id: assignmentId },
      select: {
        id: true,
        prompt: true,
        exitTicketConfigJson: true,
        submitForGrade: true,
        pointValue: true,
        tutorEnabled: true,
        title: true,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

test.describe.serial('Exit tickets, grading v2 builder', () => {
  test.beforeAll(async () => {
    await setFeatureFlag('exit-ticket-grading-v2', true);
  });

  test.afterAll(async () => {
    await setFeatureFlag('exit-ticket-grading-v2', false);
  });

  test('reflection: Prompt box, presets, grading default 5, tutor in More options', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await openNewExitTicket(page, e2eContext.exitTicketAssignmentTypeId);
    const sheet = page.getByTestId('assignment-creation-sheet');

    await expect(sheet.getByRole('radio', { name: /^Reflection/ })).toBeChecked();
    await expect(sheet.getByText('Still wondering')).toHaveCount(0);

    const prompt = sheet.locator('#assignment-create-exit-ticket-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('What did you learn today?');

    await sheet.getByRole('radio', { name: 'Most interesting' }).click();
    await expect(prompt).toContainText('What did you find most interesting');

    await sheet.getByRole('checkbox', { name: 'Grade this ticket' }).check();
    await expect(sheet.getByLabel('How many points?')).toHaveValue('5');

    await sheet.getByLabel('Title', { exact: true }).fill(REFLECTION_TITLE);
    await sheet.getByRole('button', { name: /Create Assignment/i }).click();
    await expect(
      page.getByRole('heading', { name: 'New Assignment' })
    ).toHaveCount(0);

    await expect(page.getByTestId('assignment-created-success')).toBeVisible({
      timeout: 15_000,
    });
    const stored = await storedTicket(page, REFLECTION_TITLE);
    expect(stored.submitForGrade).toBe(true);
    expect(stored.pointValue).toBe(5);
    expect(stored.exitTicketConfigJson).toMatchObject({
      promptVersion: 3,
      kind: 'reflection',
    });
  });

  test('check: pills, single-answer flow, required answer', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await openNewExitTicket(page, e2eContext.exitTicketAssignmentTypeId);
    const sheet = page.getByTestId('assignment-creation-sheet');
    await sheet.getByRole('radio', { name: /^Check for understanding/ }).click();

    await sheet.getByRole('radio', { name: 'Understand a text or source' }).click();

    const prompt = sheet.locator('#assignment-create-exit-ticket-prompt');
    await prompt.fill(CHECK_QUESTION);

    const create = sheet.getByRole('button', { name: /Create Assignment/i });
    await expect(create).toBeDisabled();

    await sheet
      .locator('#assignment-create-exit-ticket-correct-answer')
      .fill(CHECK_ANSWER);
    await expect(create).toBeDisabled();
    await sheet.getByLabel('Title', { exact: true }).fill(CHECK_TITLE);
    await expect(create).toBeEnabled();
    await create.click();
    // Wait for the create to land before reading the row (the read raced it).
    await expect(page.getByTestId('assignment-created-success')).toBeVisible({
      timeout: 15_000,
    });

    const stored = await storedTicket(page, CHECK_TITLE);
    expect(stored.prompt).toContain(CHECK_QUESTION);
    expect(stored.exitTicketConfigJson).toMatchObject({
      promptVersion: 3,
      kind: 'check',
      singleCorrectAnswer: true,
      correctAnswer: CHECK_ANSWER,
    });
  });

});

test.describe.serial('Exit tickets, current builder (flag off)', () => {
  test.beforeAll(async () => {
    await setFeatureFlag('exit-ticket-grading-v2', false);
  });

  test('the quick builder still opens check for understanding', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await openNewExitTicket(page, e2eContext.exitTicketAssignmentTypeId);
    const sheet = page.getByTestId('assignment-creation-sheet');
    await sheet.getByRole('radio', { name: /^Check for understanding/ }).click();
    await expect(sheet.getByLabel('What are you checking for?')).toBeVisible();
  });
});