/**
 * One class starter, two more on request; teacher moves broken up (Kevin,
 * Dec 9). "I do think it looks cleaner in this case just giving one", with a
 * button to see two more. And the teacher moves: "it's so much to read… you
 * gotta break it up somehow."
 *
 * Every reply is seeded: the model is never called.
 */
import type { Page } from '@playwright/test';
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag } from '../feature-flags';

const TEACHER_PASSWORD = 'teacher-e2e-password';
type Ctx = { teacherMembershipId: string; organizationId: string };

const SCRIPT =
  "I'm underlining the moment Moshe comes back and tells what he saw, because someone is speaking about something real, and I want to see whether anyone listens.";
const REPLY = [
  '# Night, pages 1–6',
  '## Class starter (5 min)',
  'Students write, then two share aloud.',
  '```yawp-daily-pages\nkind: class-starter\ntitle: Seeing and not being believed\nWrite about a time you told someone something true and they did not believe you.\n```',
  '## Read-aloud (15 min)',
  `**Model it:** Before students mark anything, think aloud with two lines from today's pages: *${SCRIPT}*`,
  '**Before you begin:**\n- Underline any moment where someone is not believed.\n- Star the first line that surprises you.',
  '**Quick check (2 min):** Ask: *Who is Moshe the Beadle?*',
].join('\n\n');

async function seed(e2eContext: Ctx) {
  const prisma = createE2EPrismaClient();
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Night, pages 1–6',
        periodMinutes: 50,
        messages: {
          create: [
            { role: 'user', content: 'A lesson on Night, pages 1–6, 50 minutes.', createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 0)) },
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

async function open(page: Page, signIn: (email: string, password: string) => Promise<void>, email: string, id: string, sent: string[]) {
  await signIn(email, TEACHER_PASSWORD);
  await page.route('**/api/domain/lesson-planner', (route) => {
    sent.push(decodeURIComponent((route.request().postData() ?? '').replace(/\+/g, ' ')));
  });
  await page.goto(`/app/lesson-planner?c=${id}`);
  await page.waitForLoadState('networkidle');
}

test.describe.serial('one class starter, and teacher moves broken up', () => {
  test.afterEach(async ({ e2eContext }) => {
    const prisma = createE2EPrismaClient();
    try {
      await prisma.lessonPlanConversation.deleteMany({ where: { membershipId: e2eContext.teacherMembershipId } });
    } finally {
      await prisma.$disconnect();
    }
  });
  test.afterAll(async () => {
    await setLessonPlannerReviewFlag('lesson_planner_stack_v2', false);
    await setLessonPlannerReviewFlag('lesson_planner_one_starter', false);
    await setLessonPlannerReviewFlag('lesson_planner_progressive', false);
  });

  test('one class starter, with a button that asks for two more', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_stack_v2', true);
    await setLessonPlannerReviewFlag('lesson_planner_one_starter', true);
    const id = await seed(e2eContext);
    const sent: string[] = [];
    await open(page, signIn, e2eContext.teacherEmail, id, sent);

    const card = page.getByTestId('daily-pages-card');
    await expect(card).toHaveCount(1);
    const more = card.getByTestId('daily-pages-more');
    await expect(more).toHaveText('Show two more options');
    // The button takes the place of the swap chip.
    await expect(page.getByRole('button', { name: 'Swap out the class starter prompt' })).toHaveCount(0);

    await more.click();
    await expect.poll(() => sent.join('\n')).toContain('Show me two other class starter options');
  });

  test('with the flag off, no button', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_stack_v2', true);
    await setLessonPlannerReviewFlag('lesson_planner_one_starter', false);
    const id = await seed(e2eContext);
    await open(page, signIn, e2eContext.teacherEmail, id, []);
    await expect(page.getByTestId('daily-pages-card')).toHaveCount(1);
    await expect(page.getByTestId('daily-pages-more')).toHaveCount(0);
  });

  test('teacher moves: each label a small heading, the think-aloud set apart', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_stack_v2', true);
    await setLessonPlannerReviewFlag('lesson_planner_progressive', true);
    const id = await seed(e2eContext);
    await open(page, signIn, e2eContext.teacherEmail, id, []);

    const moves = page.getByTestId('step-moves').filter({ hasText: 'Model it' });
    await moves.locator('summary').click();
    await expect(moves.locator('h4')).toHaveText(['Model it', 'Before you begin', 'Quick check (2 min)']);
    await expect(moves.locator('blockquote')).toContainText('Moshe comes back');
    await expect(moves.locator('li')).toHaveCount(2);
  });
});
