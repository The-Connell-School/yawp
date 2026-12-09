/**
 * The care note as a dropdown (Kevin, Dec 9). What the work holds stays in
 * view; how to handle it opens on a click, like a step's teacher moves. With
 * `lesson_planner_progressive`, which folds those; off, a paragraph as before.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag } from '../feature-flags';

const TEACHER_PASSWORD = 'teacher-e2e-password';
const SUMMARY = 'Night contains genocide and the deaths of children.';
const BODY = 'On day 1, tell students in general terms what kind of hard content is in the book';

const REPLY = [
  '# Introducing Night',
  '',
  `**Care note:** ${SUMMARY} ${BODY}, and say how a student can step out of a hard scene or talk to you or the school counselor.`,
  '',
  'Are these the main ideas you want, broken into these days?',
].join('\n');

type Ctx = { teacherMembershipId: string; organizationId: string };

async function seed(e2eContext: Ctx) {
  const prisma = createE2EPrismaClient();
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Introducing Night',
        messages: {
          create: [
            { role: 'user', content: 'Plan a unit introducing Night by Elie Wiesel.', createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 0)) },
            { role: 'assistant', content: REPLY, createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 1)) },
          ],
        },
      },
      select: { id: true },
    });
    return conversation.id;
  } finally {
    await prisma.$disconnect();
  }
}

test.describe.serial('the care note', () => {
  test.afterAll(async () => {
    await setLessonPlannerReviewFlag('lesson_planner_progressive', false);
  });

  test('folds into a dropdown, with what the book holds still in view', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_progressive', true);
    const id = await seed(e2eContext);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.route('**/api/domain/lesson-planner', () => {});
    await page.goto(`/app/lesson-planner?c=${id}`);
    await page.waitForLoadState('networkidle');

    const note = page.getByTestId('care-note');
    await expect(note).toBeVisible();
    await expect(note).not.toHaveAttribute('open', /.*/);
    await expect(note.locator('summary')).toContainText(SUMMARY);
    await expect(note.getByText(BODY)).toBeHidden();

    await note.locator('summary').click();
    await expect(note.getByText(BODY)).toBeVisible();
    // The rest of the reply is untouched.
    await expect(page.getByText('Are these the main ideas you want, broken into these days?')).toBeVisible();
  });

  test('with the flag off, a paragraph as before', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_progressive', false);
    const id = await seed(e2eContext);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.route('**/api/domain/lesson-planner', () => {});
    await page.goto(`/app/lesson-planner?c=${id}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('care-note')).toHaveCount(0);
    await expect(page.getByText(BODY, { exact: false })).toBeVisible();
  });
});
