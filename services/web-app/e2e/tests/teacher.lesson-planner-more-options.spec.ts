import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag } from '../feature-flags';

// "Show me two more options" lives on the reply it is about (Kevin, Dec 10):
// under the handout or the set of options, on any reply, not as a chip below
// the last one. Clicking it sends the ask as a new turn at the bottom of the
// chat. Every reply is seeded, and the send is caught, so no model is called.

const TEACHER_PASSWORD = 'teacher-e2e-password';
const FLAG = 'lesson_planner_more_options' as const;

const HANDOUT_REPLY = [
  'Here is a tracker students fill in as they read.',
  '',
  '```yawp-material',
  'kind: handout',
  'title: Argument Tracker — Night',
  '---',
  'Claim (what Wiesel seems to be saying):',
  '```',
  '',
  '```suggestions',
  'Show me two more options',
  'Build the slide deck for this lesson',
  '```',
].join('\n');

const starter = (title: string, prompt: string) =>
  ['```yawp-daily-pages', 'kind: class-starter', `title: ${title}`, prompt, '```'].join('\n');

const STARTERS_REPLY = [
  'Three to choose from.',
  '',
  starter('Silence', 'When has staying quiet cost someone something?'),
  '',
  starter('Witness', 'What does it mean to be a witness?'),
  '',
  starter('Memory', 'Why do people tell stories about terrible things?'),
].join('\n');

async function seedConversation(
  e2eContext: { teacherMembershipId: string; organizationId: string },
  replies: string[]
) {
  const prisma = createE2EPrismaClient();
  try {
    const turns = replies.flatMap((reply, index) => [
      { role: 'user', content: `Ask ${index + 1} about Night.` },
      { role: 'assistant', content: reply },
    ]);
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Night — more options',
        messages: {
          create: turns.map((turn, index) => ({
            ...turn,
            createdAt: new Date(Date.UTC(2026, 11, 10, 10, 0, index)),
          })),
        },
      },
      select: { id: true },
    });
    return conversation.id;
  } finally {
    await prisma.$disconnect();
  }
}

function sentMessages(asked: string[]) {
  return decodeURIComponent(asked.join('\n').replace(/\+/g, ' '));
}

test.describe.serial('Lesson Planner: two more options, on the reply itself', () => {
  test.afterAll(async () => {
    await setLessonPlannerReviewFlag(FLAG, false);
  });

  test('flag off: the chip stays below the reply and nothing is on the card', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await setLessonPlannerReviewFlag(FLAG, false);
    const conversationId = await seedConversation(e2eContext, [HANDOUT_REPLY]);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.goto(`/app/lesson-planner?c=${conversationId}`);

    await expect(page.getByTestId('material-card')).toBeVisible();
    await expect(page.getByTestId('more-options')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show me two more options' })).toBeVisible();
  });

  test('the handout carries the button, and the chip below goes', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await setLessonPlannerReviewFlag(FLAG, true);
    const conversationId = await seedConversation(e2eContext, [HANDOUT_REPLY]);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.goto(`/app/lesson-planner?c=${conversationId}`);

    const more = page.getByTestId('more-options');
    await expect(more).toHaveCount(1);
    await expect(more).toHaveText('Show me two more options');
    // The model's own chip would be the same ask twice; the others stay.
    await expect(page.getByRole('button', { name: 'Build the slide deck for this lesson' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Show me two more options', exact: true })
    ).toHaveCount(1);

    const asked: string[] = [];
    await page.route('**/api/domain/lesson-planner', (route) => {
      asked.push(route.request().postData() ?? '');
    });
    await more.click();
    await expect
      .poll(() => sentMessages(asked))
      .toContain('Show me two more handout options, different from “Argument Tracker — Night”.');
    // A new turn at the bottom of the chat: the teacher's ask, after the reply.
    const turns = page.locator('[data-role]');
    await expect(turns.last()).toHaveAttribute('data-role', 'user');
    await expect(turns.last()).toContainText('Show me two more handout options');
  });

  test('an earlier reply keeps its button, and a set of options asks as a set', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await setLessonPlannerReviewFlag(FLAG, true);
    const conversationId = await seedConversation(e2eContext, [
      STARTERS_REPLY,
      'Glad that helps. What should we plan next?',
    ]);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.goto(`/app/lesson-planner?c=${conversationId}`);

    const row = page.getByTestId('option-row');
    await expect(row.getByTestId('option-row-item')).toHaveCount(3);
    // One button for the set, not one per card.
    const more = page.getByTestId('more-options');
    await expect(more).toHaveCount(1);

    const asked: string[] = [];
    await page.route('**/api/domain/lesson-planner', (route) => {
      asked.push(route.request().postData() ?? '');
    });
    await more.click();
    await expect
      .poll(() => sentMessages(asked))
      .toContain('Show me two more class starter options, different from these.');
    const turns = page.locator('[data-role]');
    await expect(turns.last()).toHaveAttribute('data-role', 'user');
    // The chat goes to the bottom, where the new reply will come in.
    await expect(turns.last()).toBeInViewport();
  });
});
