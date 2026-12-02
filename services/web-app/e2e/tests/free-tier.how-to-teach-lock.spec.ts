import { expect, test } from '../test-setup';
import { setFreeTierFlag, setFeatureFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';

const FREE_TEACHER_EMAIL =
  process.env.E2E_FREE_CLASSROOM_TEACHER_EMAIL ?? 'dev.teacher.free@yawp.local';
const FREE_TEACHER_PASSWORD = 'yawp-dev';

// Brian, Dec 2 2026: the whole Thesis-Driven Essay is open on the free tier,
// with its slide decks, lesson plans and tutorial videos. Until then only the
// Pre-writing and Thesis Statement lessons were.
test.describe('free tier: Thesis-Driven Essay How to Teach It', () => {
  test.beforeEach(async () => {
    await setFreeTierFlag(true);
    await setFeatureFlag('assignment-type-landing-v2', true);
  });

  test('free teachers can fetch every Thesis-Driven Essay course file', async ({
    page,
    signIn,
  }) => {
    await signIn(FREE_TEACHER_EMAIL, FREE_TEACHER_PASSWORD);
    for (const path of [
      '/courses/thesis-driven-essay/01-introduction-to-yawp.pptx',
      '/courses/thesis-driven-essay/02-pre-writing.pptx',
      '/courses/thesis-driven-essay/03-develop-your-thesis-statement.pptx',
      '/courses/thesis-driven-essay/04-introduction-paragraph.pptx',
      '/courses/thesis-driven-essay/tutorials/02-pre-writing.mp4',
      '/courses/thesis-driven-essay/tutorials/05-body-paragraphs.mp4',
    ]) {
      expect((await page.request.get(path)).status(), path).not.toBe(403);
    }
  });

  test('the Thesis-Driven Essay page and its guide show How to Teach It unlocked', async ({
    page,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const type = await prisma.assignmentType.findFirst({
      where: {
        archivedAt: null,
        title: { equals: 'The Thesis-Driven Essay', mode: 'insensitive' },
      },
      select: { id: true },
    });
    await prisma.$disconnect();
    if (!type) test.skip();

    await signIn(FREE_TEACHER_EMAIL, FREE_TEACHER_PASSWORD);
    await page.goto(`/app/assignment-types/${type!.id}`);
    await expect(page.getByTestId('how-to-teach-spotlight')).toBeVisible();
    await expect(page.getByTestId('how-to-teach-site-license-locked')).toHaveCount(0);

    await page.goto(`/app/assignment-types/${type!.id}/how-it-works`);
    await expect(page.getByTestId('how-to-teach-site-license-locked')).toHaveCount(0);

    const tutorial = await page.request.get(
      `/app/assignment-types/${type!.id}/tutorial/2`
    );
    expect(tutorial.status()).not.toBe(403);
  });
});
