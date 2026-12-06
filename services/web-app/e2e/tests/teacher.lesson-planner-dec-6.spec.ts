/**
 * Lesson Planner changes from Kevin's notes of Dec 6: the companion text is a
 * fork the teacher must take, a quick reference at the top of a plan, a
 * handout or slides for a context step, and a whole-lesson deck built from the
 * lesson's own parts, chosen in the moment when they are not yet.
 *
 * Every reply is seeded: the model is never called. Requests to the planner
 * are caught and aborted, and what was asked is read from them.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag, type LessonPlannerReviewFlag } from '../feature-flags';
import { DAY_ONE_REPLY } from '../fixtures/lesson-planner/day-one-reply';

const TEACHER_PASSWORD = 'teacher-e2e-password';
const FLAGS: LessonPlannerReviewFlag[] = ['lesson_planner_intake_v2', 'lesson_planner_stack_v2'];

type Ctx = { teacherMembershipId: string; organizationId: string; teacherEmail: string };
type Turn = { role: 'user' | 'assistant'; content: string };

async function seed(e2eContext: Ctx, turns: Turn[]) {
  const prisma = createE2EPrismaClient();
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Dec 6',
        periodMinutes: 50,
        lessonClassLabel: 'English 11 · Period 5',
        messages: {
          create: turns.map((turn, index) => ({ ...turn, createdAt: new Date(Date.UTC(2026, 11, 6, 10, 0, index)) })),
        },
      },
      select: { id: true },
    });
    return conversation.id;
  } finally {
    await prisma.$disconnect();
  }
}

async function open(
  page: import('@playwright/test').Page,
  e2eContext: Ctx,
  signIn: (email: string, password: string) => Promise<void>,
  reply: string,
  request = 'Day one of The Things They Carried, English 10, 50 minutes.'
) {
  const conversationId = await seed(e2eContext, [
    { role: 'user', content: request },
    { role: 'assistant', content: reply },
  ]);
  await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
  await page.goto(`/app/lesson-planner?c=${conversationId}`);
  return conversationId;
}

/** Everything sent to the planner, decoded, as the test goes. */
async function catchPlannerRequests(page: import('@playwright/test').Page) {
  const asked: string[] = [];
  await page.route('**/api/domain/lesson-planner', (route) => {
    asked.push(route.request().postData() ?? '');
    return route.abort();
  });
  return () => decodeURIComponent(asked.join('\n').replace(/\+/g, ' '));
}

const starter = (text: string) => '```yawp-daily-pages\nkind: class-starter\n' + text + '\n```';
const HEMINGWAY_REPLY = [
  '# Day One',
  '## Class starter (5 min)',
  'While everyone settles, students write to one of the three prompts below.',
  'Pick one:',
  starter('Think of a conversation where the real issue was never actually named.'),
  starter('Describe a time someone said one thing and meant another.'),
  starter('What do people avoid saying out loud?'),
  '## Mini-lesson: the iceberg (15 min)',
  'Teach the iceberg theory with the opening of "Hills Like White Elephants".',
].join('\n\n');

test.describe("Lesson Planner — Kevin's notes, Dec 6", () => {
  test.beforeEach(async () => {
    for (const flag of FLAGS) await setLessonPlannerReviewFlag(flag, true);
  });
  test.afterEach(async ({ e2eContext }) => {
    const prisma = createE2EPrismaClient();
    try {
      await prisma.lessonPlanConversation.deleteMany({ where: { membershipId: e2eContext.teacherMembershipId } });
      await prisma.lessonPlanUnit.deleteMany({ where: { membershipId: e2eContext.teacherMembershipId } });
    } finally {
      await prisma.$disconnect();
    }
    for (const flag of FLAGS) await setLessonPlannerReviewFlag(flag, false);
  });

  test('a companion text is yes or no first, and its list opens only on yes', async ({ page, signIn, e2eContext }) => {
    const reply =
      'A few choices before I build the lesson:\n\n```yawp-ask\n' +
      'companion: "London" — William Blake, poem, 1794: power and freedom\n' +
      'companion: "We Wear the Mask" — Paul Laurence Dunbar, poem, 1896: identity and truth\n```';
    await open(page, e2eContext, signIn, reply, 'A lesson on Fahrenheit 451 Part 2, paired with a poem.');
    const step = page.getByTestId('intake-companion');
    await expect(step).toContainText('Do you want a companion text?');
    await expect(page.getByTestId('intake-companion-yes')).toContainText('London');
    await expect(page.getByTestId('intake-companion-options')).toHaveCount(0);
    await expect(page.getByTestId('lesson-ask-send')).toBeDisabled();
    await page.getByTestId('intake-companion-yes').click();
    await expect(page.getByTestId('intake-companion-options')).toContainText('You choose');
    await expect(page.getByTestId('lesson-ask-send')).toBeDisabled();
    await page.getByTestId('intake-companion-no').click();
    await expect(page.getByTestId('lesson-ask-send')).toBeEnabled();
  });

  test('a plan opens with a closed quick reference that jumps to each step', async ({ page, signIn, e2eContext }) => {
    await open(page, e2eContext, signIn, DAY_ONE_REPLY);
    const top = page.getByTestId('plan-quick-reference');
    await expect(top).toContainText('Quick reference');
    await expect(top.getByTestId('quick-ref-step').first()).toBeHidden();
    await top.locator('summary').click();
    await top.getByTestId('quick-ref-step').filter({ hasText: 'Read aloud' }).click();
    await expect(page.getByTestId('plan-segment').filter({ hasText: 'Read aloud' })).toBeInViewport();
    await expect(page.getByTestId('plan-steps')).toContainText('Quick reference');
  });

  test('the context step offers a handout and slides of its own', async ({ page, signIn, e2eContext }) => {
    await open(page, e2eContext, signIn, DAY_ONE_REPLY);
    const actions = page.getByTestId('step-make-actions');
    await expect(actions).toHaveCount(1);
    const asked = await catchPlannerRequests(page);
    await actions.getByTestId('step-make-handout').click();
    await expect.poll(asked).toContain('Make a student handout for just the “Framing” part of this lesson.');
  });

  test('slides for one part ask whether it is that part or the whole lesson', async ({ page, signIn, e2eContext }) => {
    await open(page, e2eContext, signIn, DAY_ONE_REPLY);
    const asked = await catchPlannerRequests(page);
    await page.getByTestId('step-make-slides').click();
    const scope = page.getByTestId('step-slides-scope');
    await expect(scope).toContainText('Just this part');
    await expect(scope).toContainText('The whole lesson');
    await scope.getByTestId('step-slides-this-part').click();
    await expect.poll(asked).toContain('Build a slide deck for just the “Framing” part of this lesson');
  });

  test('a whole-lesson deck asks for the missing class starter, files the parts, then builds from the stack', async ({
    page,
    signIn,
    e2eContext,
  }) => {
    await open(page, e2eContext, signIn, HEMINGWAY_REPLY, 'Hemingway, day one, 50 minutes.');
    const filed = page.waitForResponse(
      (response) =>
        response.url().includes('/api/domain/lesson-planner/packet') &&
        (response.request().postData() ?? '').includes('keep-all')
    );
    const asked = await catchPlannerRequests(page);
    await page.getByRole('button', { name: 'Build the slide deck for this lesson' }).click();
    const dialog = page.getByTestId('deck-pieces-dialog');
    await expect(dialog).toContainText('Class starter');
    await expect(dialog.getByTestId('deck-pieces-build')).toBeDisabled();
    await dialog.getByTestId('deck-pieces-option').first().click();
    await expect(dialog.getByTestId('deck-pieces-build')).toBeEnabled();
    await dialog.getByTestId('deck-pieces-build').click();
    await filed;
    await expect.poll(asked).toContain('Build the slide deck from my stack');
  });

  test('a day of a unit, wrapped up, offers the way back to the unit map', async ({ page, signIn, e2eContext }) => {
    const prisma = createE2EPrismaClient();
    let mapId: string;
    let dayId: string;
    try {
      const unit = await prisma.lessonPlanUnit.create({
        data: { membershipId: e2eContext.teacherMembershipId, organizationId: e2eContext.organizationId, title: 'Fahrenheit 451' },
        select: { id: true },
      });
      const base = { membershipId: e2eContext.teacherMembershipId, organizationId: e2eContext.organizationId, unitId: unit.id };
      const at = (second: number) => new Date(Date.UTC(2026, 11, 6, 10, 0, second));
      mapId = (
        await prisma.lessonPlanConversation.create({
          data: {
            ...base,
            title: 'Fahrenheit 451 unit',
            unitDay: null,
            messages: { create: [{ role: 'user', content: 'A unit on Fahrenheit 451.', createdAt: at(0) }, { role: 'assistant', content: 'Here is the arc.', createdAt: at(1) }] },
          },
          select: { id: true },
        })
      ).id;
      dayId = (
        await prisma.lessonPlanConversation.create({
          data: {
            ...base,
            title: 'Day 1 — Into the world of the novel',
            unitDay: 1,
            messages: {
              create: [
                { role: 'user', content: 'Build day 1 in full.', createdAt: at(2) },
                { role: 'assistant', content: DAY_ONE_REPLY, createdAt: at(3) },
                { role: 'user', content: "I'm done for today", createdAt: at(4) },
                { role: 'assistant', content: "That's a full, rich day one. Enjoy the rest of your day!", createdAt: at(5) },
              ],
            },
          },
          select: { id: true },
        })
      ).id;
    } finally {
      await prisma.$disconnect();
    }
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.goto(`/app/lesson-planner?c=${dayId}`);
    const back = page.getByTestId('wrapup-back-to-unit-map');
    await expect(back).toContainText('Back to the unit map');
    // Said once: the wrap-up does not offer "I'm done for today" again.
    await expect(page.getByRole('button', { name: "I'm done for today" })).toHaveCount(0);
    await back.click();
    await expect(page).toHaveURL(new RegExp(`c=${mapId}`));
  });
});
