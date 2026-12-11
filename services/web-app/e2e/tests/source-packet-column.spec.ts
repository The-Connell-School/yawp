import { test, expect } from '../test-setup';
import { setFeatureFlag } from '../feature-flags';
import { createE2EPrismaClient } from '../prisma-client';

const TEST_PACKET = {
  version: 1,
  libraryEntryId: 'e2e-sources',
  title: 'E2E packet',
  introduction: 'Read the six sources before you write.',
  task: 'Write an essay that synthesizes at least three of the sources.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Park Service',
      introLine: 'The following is excerpted from a National Park Service page.',
      citation: 'National Park Service, "Night Skies," nps.gov.',
      mediaType: 'text',
      body: 'Half of the Earth is in darkness at any given time.',
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'City council',
      introLine: 'The following is an opinion piece written for practice.',
      citation: 'Written for Yawp! practice.',
      mediaType: 'text',
      body: 'Our town should dim its streetlights after midnight.',
      origin: 'original',
    },
  ],
};

async function setPacketOnEditedDocument(documentId: string, packet: unknown) {
  const prisma = createE2EPrismaClient();
  try {
    const doc = await prisma.document.findUniqueOrThrow({
      where: { id: documentId },
      select: { assignmentId: true },
    });
    if (!doc.assignmentId) throw new Error('Seeded document has no assignment');
    await prisma.assignment.update({
      where: { id: doc.assignmentId },
      // Plain null clears the column here; the generated type wants Prisma.DbNull.
      data: { sourcePacket: (packet === null ? null : packet) as never },
    });
  } finally {
    await prisma.$disconnect();
  }
}

test.describe('Sources column in the current editor', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterEach(async ({ e2eContext }) => {
    await setPacketOnEditedDocument(e2eContext.editedDocumentId, null);
    await setFeatureFlag('source_packets', false);
  });

  test('shows the packet beside the essay with tabs, full screen, and hide/show', async ({
    page,
    signIn,
    e2eContext,
    helpers,
  }) => {
    await setFeatureFlag('source_packets', true);
    await setPacketOnEditedDocument(e2eContext.editedDocumentId, TEST_PACKET);

    await signIn('jdoe@brock.software', 'johndoe');
    await page.setViewportSize({ width: 1440, height: 900 });
    await helpers.openDocument(e2eContext.editedDocumentId, { retry: true });
    await expect(page.locator('[data-document-editor-version="v2"]')).toBeVisible({
      timeout: 15_000,
    });

    const column = page.getByTestId('source-packet-column');
    await expect(column).toBeVisible();
    await expect(column.getByRole('tab', { name: 'Prompt' })).toBeVisible();
    await expect(column).toContainText('Write an essay that synthesizes');

    await column.getByRole('tab', { name: /Source A/ }).click();
    await expect(column).toContainText('excerpted from a National Park Service page');
    await expect(column).toContainText('Half of the Earth is in darkness');
    await expect(column).toContainText('nps.gov');

    await column.getByRole('tab', { name: /Source B/ }).click();
    await expect(column).toContainText('dim its streetlights');

    // The essay stays on screen, and the sources sit to its right.
    await expect(helpers.getEditor()).toBeVisible();
    const editorBox = await helpers.getEditor().boundingBox();
    const columnBox = await column.boundingBox();
    expect(columnBox!.x).toBeGreaterThan(editorBox!.x);

    await column.getByRole('button', { name: 'Full screen' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('dim its streetlights');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await column.getByRole('button', { name: 'Hide sources' }).click();
    await expect(column).toHaveAttribute('data-collapsed', 'true');
    await column.getByRole('button', { name: 'Show sources' }).click();
    await expect(column).toHaveAttribute('data-collapsed', 'false');
  });

  test('classic editor: blue Tutor, then the document, then Sources | Comments on the right', async ({
    page,
    signIn,
    e2eContext,
    helpers,
  }) => {
    await setFeatureFlag('source_packets', true);
    await setPacketOnEditedDocument(e2eContext.editedDocumentId, TEST_PACKET);

    // Staff can open the classic (v1) editor, the one production uses.
    await signIn('admin.e2e@yawp.test', 'admin-e2e-password');
    await page.setViewportSize({ width: 1440, height: 900 });
    await helpers.openDocument(`${e2eContext.editedDocumentId}?editor=v1`, {
      retry: true,
    });
    await expect(page.locator('[data-document-editor-version="v1"]')).toBeVisible({
      timeout: 15_000,
    });

    const rail = page.getByTestId('source-packet-side-rail');
    await expect(rail).toBeVisible();
    await rail.getByRole('tab', { name: /Source A/ }).click();
    await expect(rail).toContainText('Half of the Earth is in darkness');

    const editorBox = await helpers.getEditor().boundingBox();
    const railBox = await rail.boundingBox();
    expect(railBox!.x).toBeGreaterThan(editorBox!.x + editorBox!.width - 1);
    // Same split as the Comments column on an assignment without sources
    // (Brian, Dec 11): the rail is 3/5 the width of the document column.
    const ratio = railBox!.width / (railBox!.x - editorBox!.x);
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(0.7);

    await rail.getByRole('button', { name: 'Comments', exact: true }).click();
    await expect(rail.getByTestId('source-packet-column')).toHaveCount(0);
    await rail.getByRole('button', { name: 'Sources', exact: true }).click();
    await expect(rail.getByTestId('source-packet-column')).toBeVisible();
  });

  test('no column when the flag is off', async ({ page, signIn, e2eContext, helpers }) => {
    await setFeatureFlag('source_packets', false);
    await setPacketOnEditedDocument(e2eContext.editedDocumentId, TEST_PACKET);

    await signIn('jdoe@brock.software', 'johndoe');
    await page.setViewportSize({ width: 1440, height: 900 });
    await helpers.openDocument(e2eContext.editedDocumentId, { retry: true });
    await expect(page.locator('[data-document-editor-version="v2"]')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('source-packet-column')).toHaveCount(0);
  });
});
