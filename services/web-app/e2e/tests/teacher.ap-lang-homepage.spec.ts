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
    await expect(page).toHaveURL(new RegExp(`/app/(assignment-types/${ids.ap_lang_argument}|assignments/new)`));
  });

  test('flag off: the homepage sends teachers to the dashboard', async ({ page, e2eContext, signIn }) => {
    await ensureApLangTypes(e2eContext.organizationId);
    await setFeatureFlag('ap_lang_practice', false);
    await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
    await page.goto('/app/ap-lang');
    await expect(page).toHaveURL(/\/app\/?$/);
  });
});
