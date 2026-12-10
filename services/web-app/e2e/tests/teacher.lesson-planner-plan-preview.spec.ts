/**
 * Preview the lesson plan PDF (Kevin, Dec 10): on the stack page, Preview
 * opens the plan's PDF right there, to read before it is downloaded or
 * printed. Behind lesson_planner_plan_preview. Every reply is seeded: the
 * model is never called.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { setLessonPlannerReviewFlag, type LessonPlannerReviewFlag } from '../feature-flags';
import { DAY_ONE_REPLY } from '../fixtures/lesson-planner/day-one-reply';

const TEACHER_PASSWORD = 'teacher-e2e-password';

const STACK_FLAGS: LessonPlannerReviewFlag[] = [
  'lesson_planner_stack_v2',
  'lesson_planner_stack_v3',
  'lesson_planner_plan_export_v2',
];

type Ctx = { teacherMembershipId: string; organizationId: string };

async function seedDayOne(page: import('@playwright/test').Page, e2eContext: Ctx) {
  const prisma = createE2EPrismaClient();
  let conversationId: string;
  let messageId: string;
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: e2eContext.teacherMembershipId,
        organizationId: e2eContext.organizationId,
        title: 'Day One',
        periodMinutes: 50,
        messages: {
          create: [
            { role: 'user', content: 'Day one of The Things They Carried, English 11, 50 minutes.', createdAt: new Date(Date.UTC(2026, 11, 10, 10, 0, 0)) },
            { role: 'assistant', content: DAY_ONE_REPLY, createdAt: new Date(Date.UTC(2026, 11, 10, 10, 0, 1)) },
          ],
        },
      },
      select: { id: true, messages: { where: { role: 'assistant' }, select: { id: true } } },
    });
    conversationId = conversation.id;
    messageId = conversation.messages[0]!.id;
  } finally {
    await prisma.$disconnect();
  }
  const kept = await page.request.post('/api/domain/lesson-planner/packet', {
    form: { intent: 'keep-all', conversationId, messageId },
  });
  expect(kept.ok()).toBe(true);
  return conversationId;
}

test.describe.serial('Lesson Planner: preview the lesson plan PDF', () => {
  test.afterEach(async () => {
    for (const flag of [...STACK_FLAGS, 'lesson_planner_teach_notes', 'lesson_planner_plan_preview'] as const) {
      await setLessonPlannerReviewFlag(flag, false);
    }
  });

  test('flag off: the plan row is Word, Google Docs and PDF, as before', async ({ page, signIn, e2eContext }) => {
    for (const flag of STACK_FLAGS) await setLessonPlannerReviewFlag(flag, true);
    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    const conversationId = await seedDayOne(page, e2eContext);
    await page.goto(`/app/lesson-planner/${conversationId}/packet`);
    await expect(page.getByTestId('plan-pdf-v3')).toBeVisible();
    await expect(page.getByTestId('plan-preview')).toHaveCount(0);
  });

  for (const teachNotes of [false, true]) {
    test(`Preview opens the plan PDF on the page (${teachNotes ? 'Print it for class' : 'Take it to class'})`, async ({
      page,
      signIn,
      e2eContext,
    }) => {
      for (const flag of STACK_FLAGS) await setLessonPlannerReviewFlag(flag, true);
      await setLessonPlannerReviewFlag('lesson_planner_teach_notes', teachNotes);
      await setLessonPlannerReviewFlag('lesson_planner_plan_preview', true);
      await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
      const conversationId = await seedDayOne(page, e2eContext);
      await page.goto(`/app/lesson-planner/${conversationId}/packet`);

      const box = page.getByTestId(teachNotes ? 'print-for-class' : 'take-to-class');
      // The downloads stay; Preview sits beside them.
      await expect(box.getByTestId('plan-pdf-v3')).toBeVisible();
      await box.getByTestId('plan-preview').click();

      const dialog = page.getByRole('dialog', { name: 'Lesson plan' });
      await expect(dialog).toBeVisible();
      const frame = dialog.getByTestId('plan-preview-frame');
      const src = await frame.getAttribute('src');
      expect(src).toContain(`/app/lesson-planner/${conversationId}/plan.pdf?view=inline`);

      // The same PDF, shown in the page rather than saved.
      const pdf = await page.request.get(src!.split('#')[0]!);
      expect(pdf.ok()).toBe(true);
      expect(pdf.headers()['content-type']).toBe('application/pdf');
      expect(pdf.headers()['content-disposition']).toMatch(/^inline;/);

      // Download and a new tab are one click away; Close shuts it.
      await expect(dialog.getByTestId('plan-preview-download')).toHaveAttribute(
        'href',
        `/app/lesson-planner/${conversationId}/plan.pdf`
      );
      await expect(dialog.getByTestId('plan-preview-new-tab')).toHaveAttribute('target', '_blank');
      await dialog.getByRole('button', { name: 'Close' }).first().click();
      await expect(dialog).toHaveCount(0);
    });
  }
});
