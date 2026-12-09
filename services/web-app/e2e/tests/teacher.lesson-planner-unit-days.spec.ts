/**
 * How many days a unit runs (Kevin, Dec 9). The card before a unit asked the
 * class, the goal and a companion, and the planner then built an 11-day map
 * nobody had asked for. With `lesson_planner_unit_days` the card asks how many
 * class periods the unit runs, even when the planner left the question out.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag } from '../feature-flags';

const TEACHER_PASSWORD = 'teacher-e2e-password';

// The card as the planner wrote it in Kevin's screenshot: no `days` line.
const CARD =
  'A few choices before I build the map:\n\n' +
  '```yawp-ask\n' +
  'goal: Explain the historical context of the memoir and why its point of view matters\n' +
  'goal: Read a first-person witness account closely\n' +
  'companion: “Shema” — Primo Levi, poem, 1946: bearing witness\n' +
  '```';

type Ctx = { teacherMembershipId: string; organizationId: string };

async function seedCard(e2eContext: Ctx, request: string) {
  const prisma = createE2EPrismaClient();
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Introducing Night',
        messages: {
          create: [
            { role: 'user', content: request, createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 0)) },
            { role: 'assistant', content: CARD, createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 1)) },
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

test.describe.serial('the card before a unit asks how many days it runs', () => {
  test.beforeAll(async () => {
    await setLessonPlannerReviewFlag('lesson_planner_intake_v2', true);
  });
  test.afterAll(async () => {
    await setLessonPlannerReviewFlag('lesson_planner_intake_v2', false);
    await setLessonPlannerReviewFlag('lesson_planner_unit_days', false);
  });

  test('with the flag on: set the days, and the answer says them', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_unit_days', true);
    const id = await seedCard(e2eContext, 'Plan a unit introducing Night by Elie Wiesel.');
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    const asked: string[] = [];
    await page.route('**/api/domain/lesson-planner', (route) => {
      asked.push(route.request().postData() ?? '');
    });
    await page.goto(`/app/lesson-planner?c=${id}`);
    await page.waitForLoadState('networkidle');

    const card = page.getByTestId('lesson-intake-card');
    const days = card.getByTestId('intake-days');
    await expect(days).toBeVisible();
    // Unset until the teacher says, and the card waits for it.
    await expect(card.getByTestId('intake-days-input')).toHaveValue('');
    await expect(card.getByTestId('lesson-ask-next')).toBeDisabled();
    await card.getByTestId('intake-days-input').fill('10');
    await days.getByRole('button', { name: 'One more class period' }).click();
    await expect(card.getByTestId('intake-days-input')).toHaveValue('11');

    await card.getByTestId('lesson-ask-next').click();
    await card.getByRole('radio', { name: /Explain the historical context/ }).check();
    await card.getByTestId('lesson-ask-next').click();
    await card.getByRole('radio', { name: 'No companion text' }).check();
    await expect(card.getByTestId('intake-summary')).toContainText('It runs 11 class periods.');

    await card.getByTestId('lesson-ask-send').click();
    await expect.poll(() => asked.join('\n')).toContain('It+runs+11+class+periods.');
  });

  test('not asked when the request said how long', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_unit_days', true);
    const id = await seedCard(e2eContext, 'Plan an 8-day unit introducing Night by Elie Wiesel.');
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.route('**/api/domain/lesson-planner', () => {});
    await page.goto(`/app/lesson-planner?c=${id}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('lesson-intake-card')).toBeVisible();
    await expect(page.getByTestId('intake-days')).toHaveCount(0);
  });

  test('with the flag off, the card is as before', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_unit_days', false);
    const id = await seedCard(e2eContext, 'Plan a unit introducing Night by Elie Wiesel.');
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.route('**/api/domain/lesson-planner', () => {});
    await page.goto(`/app/lesson-planner?c=${id}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('lesson-intake-card')).toBeVisible();
    await expect(page.getByTestId('intake-days')).toHaveCount(0);
  });
});
