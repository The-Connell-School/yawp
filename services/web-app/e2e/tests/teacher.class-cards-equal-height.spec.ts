import type { Page } from '@playwright/test';
import { expect, test } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { assignTeacherToClass } from '../db-helpers';
import { currentSchoolYear } from '../../app/utils/school-year';

/**
 * Class tiles must all be the same height, even when one class shows an extra
 * "Grade • Period" line and another does not.
 */
test.describe.serial('Teacher class cards are equal height', () => {
  let extraClassId: string | null = null;

  test.beforeAll(async () => {
    const prisma = createE2EPrismaClient();
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const ctxPath = path.resolve(
        path.dirname(new URL(import.meta.url).pathname),
        '../.e2e-context.json'
      );
      const ctx = JSON.parse(fs.readFileSync(ctxPath, 'utf8')) as {
        teacherEmail: string;
        classId: string;
      };
      const seeded = await prisma.class.findUniqueOrThrow({
        where: { id: ctx.classId },
        select: { schoolId: true },
      });
      const run = Date.now().toString(36).toUpperCase();
      const extra = await prisma.class.create({
        data: {
          code: `EQH-${run}`.slice(0, 18),
          title: 'Equal Height Check',
          schoolId: seeded.schoolId,
          schoolYear: currentSchoolYear(),
          grade: '10',
          period: '4',
        },
      });
      extraClassId = extra.id;
      await assignTeacherToClass({
        prisma,
        teacherEmail: ctx.teacherEmail,
        classId: extra.id,
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  test.afterAll(async () => {
    if (!extraClassId) return;
    const prisma = createE2EPrismaClient();
    try {
      await prisma.class.delete({ where: { id: extraClassId } });
    } finally {
      await prisma.$disconnect();
    }
  });

  async function cardHeight(page: Page, classId: string) {
    const card = page
      .locator(`a[href="/app/my-classes/${classId}"]`)
      .first()
      .locator('xpath=..');
    await expect(card).toBeVisible();
    const box = await card.boundingBox();
    if (!box) throw new Error(`No box for class card ${classId}`);
    return box.height;
  }

  for (const route of ['/app', '/app/my-classes']) {
    test(`tiles match height on ${route}`, async ({
      page,
      e2eContext,
      signIn,
    }) => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
      await page.goto(route);
      await page.waitForLoadState('networkidle');

      // The seeded class has no title, so it shows one heading line. The extra
      // class has a title plus a "Grade 10 • Period 4" subtitle line.
      const withoutSubtitle = await cardHeight(page, e2eContext.classId);
      const withSubtitle = await cardHeight(page, extraClassId!);
      expect(Math.abs(withSubtitle - withoutSubtitle)).toBeLessThan(1);
    });
  }
});
