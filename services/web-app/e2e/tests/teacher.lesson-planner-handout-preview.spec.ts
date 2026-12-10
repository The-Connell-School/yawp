/**
 * The handout preview looks like the page it prints as (Kevin, Dec 9: "the
 * handout preview has got to be better than that... even the preview has to
 * look good"). Room to write is ruled lines, a blank in a sentence is a line,
 * and the page sits on its own white sheet.
 *
 * The reply is seeded: the model is never called.
 */
import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';

const TEACHER_PASSWORD = 'teacher-e2e-password';
type Ctx = { teacherMembershipId: string; organizationId: string };

const HANDOUT = [
  '```yawp-material',
  'kind: handout',
  'title: Argument Tracker — Night',
  '---',
  '## Argument Tracker',
  '',
  "You'll add one line to this tracker most days.",
  '',
  '**How to write a claim:** A claim is not a summary. It says what something *means*.',
  '',
  '---',
  '',
  '### Day 1 — Pages 1–6',
  '',
  'Claim (what Wiesel seems to be saying):',
  '&nbsp;',
  '&nbsp;',
  '&nbsp;',
  '',
  'Page: [__________]',
  '',
  '| Moment in the text | What people say or do | Stated or Inferred |',
  '|---|---|---|',
  '| The foreign Jews are taken away. | People forget them. | Inferred |',
  '| | | |',
  '```',
].join('\n');
const REPLY = ['# Night, day 1', '', 'Here is the tracker students keep all unit.', '', HANDOUT].join('\n');

test('a handout previews as a page: ruled lines, blanks, a sheet', async ({ page, signIn, e2eContext }) => {
  const prisma = createE2EPrismaClient();
  let id: string;
  try {
    const conversation = await prisma.lessonPlanConversation.create({
      data: {
        membershipId: (e2eContext as Ctx).teacherMembershipId,
        organizationId: (e2eContext as Ctx).organizationId,
        title: 'Night, day 1',
        messages: {
          create: [
            { role: 'user', content: 'An argument tracker for Night.', createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 0)) },
            { role: 'assistant', content: REPLY, createdAt: new Date(Date.UTC(2026, 11, 9, 10, 0, 1)) },
          ],
        },
      },
      select: { id: true },
    });
    id = conversation.id;
  } finally {
    await prisma.$disconnect();
  }
  await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
  await page.route('**/api/domain/lesson-planner', () => {});
  await page.goto(`/app/lesson-planner?c=${id}`);
  await page.waitForLoadState('networkidle');

  const card = page.getByTestId('material-card').filter({ hasText: 'Argument Tracker — Night' });
  await card.getByRole('button', { name: /Argument Tracker — Night/ }).click();
  const paper = card.getByTestId('handout-paper');
  await expect(paper).toBeVisible();
  await expect(paper.getByRole('heading', { name: 'Argument Tracker' })).toBeVisible();
  await expect(paper.locator('.hp-line')).toHaveCount(3);
  await expect(paper.locator('.hp-blank')).toHaveCount(1);
  await expect(paper).not.toContainText('[__');
  await expect(paper).not.toContainText('&nbsp;');
  await expect(paper.locator('table td')).toHaveCount(6);

  if (process.env.SHOT_DIR) {
    await page.setViewportSize({ width: 1280, height: 1600 });
    await paper.scrollIntoViewIfNeeded();
    await card.screenshot({ path: `${process.env.SHOT_DIR}/shot-handout.png` });
  }
});
