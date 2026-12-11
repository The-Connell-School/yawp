import { test, expect } from '../test-setup';
import { setFeatureFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';

// The AP Lang homepage (Brian, Dec 10, 2026), behind `ap_lang_practice`. The
// three AP Lang types are seeded by migration in real databases; here they are
// made if missing (by their unique kind) and granted to the e2e school.
const AP_LANG_TYPES = [
  { kind: 'ap_lang_synthesis', title: 'AP Lang: Synthesis Essay', position: 98011 },
  { kind: 'ap_lang_rhetorical_analysis', title: 'AP Lang: Rhetorical Analysis Essay', position: 98012 },
  { kind: 'ap_lang_argument', title: 'AP Lang: Argument Essay', position: 98013 },
] as const;

async function ensureApLangTypes(organizationId: string): Promise<Record<string, string>> {
  const prisma = createE2EPrismaClient();
  try {
    const ids: Record<string, string> = {};
    for (const type of AP_LANG_TYPES) {
      const existing = await prisma.assignmentType.findFirst({
        where: { kind: type.kind },
        select: { id: true },
      });
      const id =
        existing?.id ??
        (
          await prisma.assignmentType.create({
            data: { ...type, description: `${type.title} practice.` },
            select: { id: true },
          })
        ).id;
      await prisma.organizationAssignmentType.upsert({
        where: { organizationId_assignmentTypeId: { organizationId, assignmentTypeId: id } },
        create: { organizationId, assignmentTypeId: id },
        update: {},
      });
      ids[type.kind] = id;
    }
    return ids;
  } finally {
    await prisma.$disconnect();
  }
}

test.describe.serial('AP Lang homepage', () => {
  test.afterAll(async () => {
    await setFeatureFlag('ap_lang_practice', false);
    await setFeatureFlag('source_packets', false);
  });

  test('shows the three essays, how it works, and one library; Use prompt opens that essay', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const ids = await ensureApLangTypes(e2eContext.organizationId);
    await setFeatureFlag('ap_lang_practice', true);
    await setFeatureFlag('source_packets', true);
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');

    await page.goto('/app/ap-lang');
    const home = page.getByTestId('ap-lang-homepage');
    await expect(home.getByRole('heading', { name: 'AP Lang Essay Practice', level: 1 })).toBeVisible();
    // The tile art sits beside the description, like other homepages (Dec 11).
    const art = home.getByTestId('ap-lang-homepage-image');
    await expect(art).toHaveAttribute('src', '/img/ap/ap-lang-tile.webp');
    const artBox = await art.boundingBox();
    const titleBox = await home.getByRole('heading', { level: 1 }).boundingBox();
    expect(titleBox!.x).toBeGreaterThan(artBox!.x + artBox!.width);
    expect(await art.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    for (const name of ['Synthesis', 'Rhetorical Analysis', 'Argument']) {
      await expect(home.getByRole('heading', { name, level: 3, exact: true })).toBeVisible();
    }
    await expect(home.getByRole('heading', { name: 'How it works' })).toBeVisible();
    await expect(home.getByText('Thesis (0-1), Evidence and Commentary (0-4), and Sophistication (0-1)', { exact: false })).toBeVisible();
    await expect(home.getByTestId('ap-lang-library-ap_lang_rhetorical_analysis')).toContainText(
      "Lincoln's Second Inaugural (1865)"
    );
    await expect(home.getByTestId('ap-lang-library-ap_lang_synthesis')).toContainText(
      'Outdoor Lighting at Night'
    );

    // Choose a prompt jumps to that essay's prompts; writing your own is a link.
    await home
      .getByTestId('ap-lang-essay-ap_lang_rhetorical_analysis')
      .getByRole('link', { name: 'Choose a prompt' })
      .click();
    await expect(page).toHaveURL(/#prompts-ap_lang_rhetorical_analysis$/);
    await expect(home.getByTestId('ap-lang-library-ap_lang_rhetorical_analysis')).toBeInViewport();
    await expect(home.getByRole('link', { name: 'Or write your own prompt' })).toHaveCount(3);

    const argument = home.getByTestId('ap-lang-library-ap_lang_argument');
    await argument.getByRole('link', { name: 'Use prompt' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/app/assignments/new\\?assignmentTypeId=${ids.ap_lang_argument}`));
    await expect(page.locator("#abv3-prompt")).not.toHaveValue("");
  });

  // Brian's Dec 11 review: essay pages link back to AP Lang, and the builder
  // shows the picked sources to the right of the form with the Score my Essay
  // switch on by default.
  test('essay page links back to AP Lang; the builder shows the sources and the Score my Essay switch', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const ids = await ensureApLangTypes(e2eContext.organizationId);
    await setFeatureFlag('ap_lang_practice', true);
    await setFeatureFlag('source_packets', true);
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');

    await page.goto(`/app/assignment-types/${ids.ap_lang_synthesis}`);
    const back = page.getByTestId('back-to-ap-lang');
    await expect(back).toHaveText(/Back to AP Lang/);
    await expect(back).toHaveAttribute('href', '/app/ap-lang');
    await expect(page.locator('img[src="/img/ap/ap-lang-tile.webp"]')).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/app/assignments/new?assignmentTypeId=${ids.ap_lang_synthesis}&sourcePacketEntryId=ap-lang-synthesis-outdoor-lighting`
    );
    const panel = page.getByTestId('builder-sources-panel');
    await expect(panel).toContainText('View the sources your students will see.');
    await expect(panel.getByTestId('source-packet-column')).toBeVisible();
    // The sources sit to the right of the form.
    const formBox = await page.locator('#abv3-prompt').boundingBox();
    const panelBox = await panel.boundingBox();
    expect(panelBox!.x).toBeGreaterThan(formBox!.x + formBox!.width);
    // ...and line up with the Prompt field (Brian, Dec 11).
    const promptLabel = await page.locator('label[for="abv3-prompt"]').boundingBox();
    const panelLabel = await panel.getByText('View the sources your students will see.').boundingBox();
    expect(Math.abs(panelLabel!.y - promptLabel!.y)).toBeLessThan(6);

    // Extract from PDF is a pill under the prompt text, never on top of it.
    const pill = page.getByTestId('extract-from-pdf');
    await expect(pill).toHaveText('Extract from PDF');
    const pillBox = await pill.boundingBox();
    expect(pillBox!.y).toBeGreaterThanOrEqual(formBox!.y + formBox!.height - 1);

    const scoreSwitch = page.locator('#abv3-score-step');
    await expect(scoreSwitch).toBeVisible();
    await expect(scoreSwitch).toHaveAttribute('aria-checked', 'true');
  });

  test('flag off: the homepage sends teachers to the dashboard', async ({ page, e2eContext, signIn }) => {
    await ensureApLangTypes(e2eContext.organizationId);
    await setFeatureFlag('ap_lang_practice', false);
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto('/app/ap-lang');
    await expect(page).toHaveURL(/\/app\/?$/);
  });
});
