/**
 * A cold write (Kevin, Dec 9): an in-class essay students write on their own.
 * The stack's Create button opens the builder with the tutor off, since the
 * tutor cannot be switched once the assignment is made. Behind
 * `lesson_planner_cold_write`; off, the button leaves the tutor on.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag, type LessonPlannerReviewFlag } from '../feature-flags';

const TEACHER_PASSWORD = 'teacher-e2e-password';
const STACK_FLAGS: LessonPlannerReviewFlag[] = ['lesson_planner_stack_v2', 'lesson_planner_stack_v3'];
const PROMPT = 'What does George owe Lennie, and does he pay it?';

// As the planner writes one with the flag on: a set-up, then the cold write.
// The e2e school has Class Starter and Daily Pages, so this one-paragraph cold
// write (an activity) goes to Class Starter.
const REPLY = [
  '# Cold Write: George and Lennie',
  '',
  '## Set up the cold write (5 min) {type: context}',
  '',
  'Read the prompt aloud, say books are closed, and start the clock. The tutor is off for this one.',
  '',
  '## Cold write (40 min) {type: activity}',
  '',
  `Write: ${PROMPT}`,
  '',
  '1. Circulate for logistics only.',
].join('\n');

type Ctx = { teacherMembershipId: string; organizationId: string };

async function seedLesson(page: import('@playwright/test').Page, e2eContext: Ctx) {
  const prisma = createE2EPrismaClient();
  let ids: { conversationId: string; messageId: string };
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Cold Write: George and Lennie',
        periodMinutes: 45,
        messages: {
          create: [
            { role: 'user', content: 'A cold write on Of Mice and Men, 45 minutes.', createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 0)) },
            { role: 'assistant', content: REPLY, createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 1)) },
          ],
        },
      },
      select: { id: true, messages: { where: { role: 'assistant' }, select: { id: true } } },
    });
    ids = { conversationId: conversation.id, messageId: conversation.messages[0]!.id };
  } finally {
    await prisma.$disconnect();
  }
  const kept = await page.request.post('/api/domain/lesson-planner/packet', {
    form: { intent: 'keep-all', conversationId: ids.conversationId, messageId: ids.messageId },
  });
  expect(kept.ok()).toBe(true);
  return ids;
}

test.describe.serial('a cold write from the Lesson Planner', () => {
  test.beforeAll(async () => {
    for (const flag of STACK_FLAGS) await setLessonPlannerReviewFlag(flag, true);
  });
  test.afterAll(async () => {
    for (const flag of [...STACK_FLAGS, 'lesson_planner_cold_write' as const]) await setLessonPlannerReviewFlag(flag, false);
  });

  test('with the flag on, Create opens the builder with the prompt in and the tutor off', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_cold_write', true);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    const { conversationId } = await seedLesson(page, e2eContext);
    await page.goto(`/app/lesson-planner/${conversationId}/packet`);

    const card = page.getByTestId('run-card').filter({ has: page.getByText('Cold write', { exact: true }) });
    const create = card.getByTestId('not-in-yawp');
    await expect(create).toHaveAttribute('href', /[?&]tutor=off(&|$)/);
    // The set-up step is the teacher talking: no button.
    await expect(page.getByTestId('run-card').filter({ hasText: 'Set up the cold write' }).getByTestId('not-in-yawp')).toHaveCount(0);

    await create.click();
    await expect(page).toHaveURL(/\/app\/assignments\/new\?.*tutor=off/);
    await expect(page.locator('#abv3-prompt')).toHaveValue(new RegExp(PROMPT.replace(/[?,]/g, '.')));
    await expect(page.getByRole('switch', { name: 'Tutor enabled' })).not.toBeChecked();
    await expect(page.getByTestId('abv3-cold-write-tutor-note')).toBeVisible();
  });

  test('with the flag off, the same lesson leaves the tutor on', async ({ page, signIn, e2eContext }) => {
    await setLessonPlannerReviewFlag('lesson_planner_cold_write', false);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    const { conversationId } = await seedLesson(page, e2eContext);
    await page.goto(`/app/lesson-planner/${conversationId}/packet`);

    const create = page.getByTestId('run-card').filter({ has: page.getByText('Cold write', { exact: true }) }).getByTestId('not-in-yawp');
    await expect(create).not.toHaveAttribute('href', /tutor=off/);
    await create.click();
    await expect(page).toHaveURL(/\/app\/assignments\/new\?/);
    await expect(page.getByRole('switch', { name: 'Tutor enabled' })).toBeChecked();
    await expect(page.getByTestId('abv3-cold-write-tutor-note')).toHaveCount(0);
  });
});
