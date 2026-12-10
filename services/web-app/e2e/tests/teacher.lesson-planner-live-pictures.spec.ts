/**
 * The slide miniatures show the deck's own pictures while it is written
 * (Kevin, Dec 3: "I want teachers to feel like they recognize things").
 *
 * The planner's stream is played by hand so the loading screen stays up: each
 * slide arrives, then the picture found for it, and the miniature swaps the
 * deck's painting for that picture. Wikipedia's thumbnails are served from
 * the app's own art so the test never leaves the machine.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '../test-setup';
import { setLessonPlannerReviewFlag, type LessonPlannerReviewFlag } from '../feature-flags';

const TEACHER_PASSWORD = 'teacher-e2e-password';
const FLAGS: LessonPlannerReviewFlag[] = [
  'lesson_planner_progressive',
  'lesson_planner_deck_v2',
  'lesson_planner_deck_gallery',
  'lesson_planner_deck_kit_v4',
  'lesson_planner_deck_kit_v41',
];

const DECK = { title: 'Prometheus and the Gift of Fire', art: 'hokusai-great-wave' };
const SLIDES = [
  { layout: 'title', title: 'Prometheus and the Gift of Fire', subtitle: 'English 9 · Day 1', wants: { subject: 'Prometheus' } },
  { layout: 'big_idea', title: 'The theft', body: 'Prometheus steals fire from the gods and carries it to humanity in a hollow fennel stalk.', wants: { subject: 'Prometheus Bound' } },
  { layout: 'write', title: 'Write', question: 'Have you ever broken a rule because it seemed like the right thing to do?' },
];
const ART = join(process.cwd(), 'public/lesson-planner/art');

test.describe('Lesson Planner — the deck’s own pictures while it is written', () => {
  test.beforeEach(async () => {
    for (const flag of FLAGS) await setLessonPlannerReviewFlag(flag, true);
  });
  test.afterEach(async () => {
    for (const flag of FLAGS) await setLessonPlannerReviewFlag(flag, false);
  });

  test('a miniature swaps the painting for its slide’s picture once it is found', async ({ page, signIn, e2eContext }) => {
    await page.route('https://upload.wikimedia.org/**', (route) =>
      route.fulfill({
        contentType: 'image/jpeg',
        body: readFileSync(join(ART, route.request().url().includes('bound') ? 'turner-temeraire.jpg' : 'bierstadt-yosemite-valley.jpg')),
      })
    );
    // The planner's stream, held open and fed from the test.
    await page.addInitScript(() => {
      const original = window.fetch.bind(window);
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (new URL(url, location.href).pathname === '/api/domain/lesson-planner' && init?.method?.toUpperCase() === 'POST') {
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              (window as any).__plannerSay = (event: unknown) =>
                controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
            },
          });
          return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
        }
        return original(input, init);
      }) as typeof window.fetch;
    });
    const say = (event: unknown) => page.evaluate((e) => (window as any).__plannerSay(e), event);

    await signIn(e2eContext.teacherEmail, TEACHER_PASSWORD);
    await page.goto('/app/lesson-planner');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Message the Lesson Planner').fill('Build me slides on Prometheus for 9th grade');
    await page.getByRole('button', { name: 'Send message' }).click();
    await page.waitForFunction(() => typeof (window as any).__plannerSay === 'function');

    await say({ type: 'progress', label: 'Writing the lesson', fraction: 0.6 });
    await say({ type: 'expect', long: true });
    for (const [index, slide] of SLIDES.entries()) await say({ type: 'slide', index, slide, deck: DECK });

    const strip = page.getByTestId('live-deck');
    await expect(strip.getByTestId('live-slide')).toHaveCount(3);
    // Before its picture is found, the slide hangs the deck's painting.
    await expect(strip.locator('img[src*="upload.wikimedia.org"]')).toHaveCount(0);

    await say({
      type: 'slide-picture',
      key: 'prometheus',
      picture: { url: 'https://upload.wikimedia.org/thumb/prometheus.jpg', width: 480, height: 320, title: 'Prometheus' },
    });
    await say({
      type: 'slide-picture',
      key: 'prometheus bound',
      picture: { url: 'https://upload.wikimedia.org/thumb/prometheus-bound.jpg', width: 480, height: 320, title: 'Prometheus Bound' },
    });
    const title = strip.getByTestId('live-slide').nth(0);
    await expect(title.locator('img[src="https://upload.wikimedia.org/thumb/prometheus.jpg"]')).toBeVisible();
    const theft = strip.getByTestId('live-slide').nth(1);
    await expect(theft.locator('img[src="https://upload.wikimedia.org/thumb/prometheus-bound.jpg"]')).toBeVisible();
    // A slide that asks for no picture is drawn as before.
    await expect(strip.getByTestId('live-slide').nth(2).locator('img[src*="upload.wikimedia.org"]')).toHaveCount(0);
  });
});
