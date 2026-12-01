import { test, expect } from '../test-setup';
import { createE2EPrismaClient } from '../prisma-client';
import { currentSchoolYear } from '../../app/utils/school-year';
import bcrypt from 'bcryptjs';
import { createTeacherInvitation } from '../db-helpers';
import { E2E_UA_ORGANIZATION_ID } from '../constants';

function createPassword(password: string) {
  return { hash: bcrypt.hashSync(password, 10) };
}

/**
 * A returning teacher starts the year clean without anything being archived:
 * the school year scopes what teachers see, and students keep their old work.
 */
test.describe('School year scope', () => {
  test('a newly invited UA teacher does not inherit the previous account school year', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const suffix = Date.now().toString().slice(-8);
    const email = `ua-invited-teacher-${suffix}@yawp.test`;
    const password = 'ua-invited-teacher-password';
    const incidentYear = currentSchoolYear(
      new Date('2026-08-31T12:00:00.000Z')
    );
    const currentYear = currentSchoolYear();
    const currentStart = Number(currentYear.slice(0, 4));
    const priorYear = `${currentStart - 1}-${currentStart}`;

    expect(incidentYear).toBe('2026-2027');

    try {
      // Reproduce the same-browser identity boundary from production: the
      // prior teacher selected last year, then logged out before accepting the
      // University of Alabama invitation as a brand-new user.
      await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
      const selectPriorYear = await page.request.post('/api/school-year', {
        form: { year: priorYear },
      });
      expect(selectPriorYear.ok()).toBe(true);

      await page.goto('/app');
      await page.getByText('Settings', { exact: true }).click();
      await expect(page.getByTestId('school-year-scope')).toContainText(
        priorYear.replace('-', '–')
      );

      await page.getByRole('button', { name: 'Log out' }).click();
      await page.waitForURL('**/auth/login');

      expect(await prisma.user.count({ where: { email } })).toBe(0);

      const { otp } = await createTeacherInvitation({
        prisma,
        email,
        organizationId: E2E_UA_ORGANIZATION_ID,
      });
      const verifySearch = new URLSearchParams({
        type: 'onboard-teacher',
        target: email,
      });

      await page.goto(`/auth/inv/verify?${verifySearch}`);
      await page.getByRole('textbox', { name: /code/i }).first().fill(otp);
      await page.getByRole('button', { name: /submit/i }).click();
      await page.waitForURL('**/auth/inv/onboard-teacher**');

      await page.locator('input[name="name"]').fill('Invited UA Teacher');
      await page.locator('button[role="combobox"]').first().click();
      await page
        .getByRole('option', { name: 'UA E2E School', exact: true })
        .click();
      await page.locator('input[name="password"]').fill(password);
      await page.locator('input[name="confirmPassword"]').fill(password);
      await page.getByRole('button', { name: /create an account/i }).click();
      await page.waitForURL('**/app**');

      const createdTeacher = await prisma.user.findUnique({
        where: { email },
        select: {
          memberships: {
            where: { organizationId: E2E_UA_ORGANIZATION_ID },
            select: {
              role: true,
              schools: { select: { id: true } },
              _count: { select: { classesAsTeacher: true } },
            },
          },
        },
      });

      expect(createdTeacher?.memberships).toHaveLength(1);
      expect(createdTeacher?.memberships[0]?.role).toBe('TEACHER');
      expect(createdTeacher?.memberships[0]?.schools).toEqual([
        { id: 'ua-e2e-school' },
      ]);
      expect(createdTeacher?.memberships[0]?._count.classesAsTeacher).toBe(0);

      const inheritedScope = (await page.context().cookies()).find(
        (cookie) => cookie.name === 'school-year'
      );
      expect(inheritedScope).toBeUndefined();

      await page.getByText('Settings', { exact: true }).click();
      await expect(
        page.getByText('University of Alabama', { exact: true })
      ).toBeVisible();
      await expect(page.getByTestId('school-year-scope')).toContainText(
        currentYear.replace('-', '–')
      );
    } finally {
      await prisma.invitation.deleteMany({ where: { target: email } });
      await prisma.orgMembership.deleteMany({
        where: {
          organizationId: E2E_UA_ORGANIZATION_ID,
          user: { email },
        },
      });
      await prisma.user.deleteMany({ where: { email } });
      await prisma.$disconnect();
    }
  });

  test('a returning teacher with no current-year class lands on their newest class year', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const suffix = Date.now().toString().slice(-8);
    const email = `returning-teacher-${suffix}@yawp.test`;
    const password = 'returning-teacher-password';
    const priorYear = (() => {
      const start = Number(currentSchoolYear().slice(0, 4)) - 1;
      return `${start}-${start + 1}`;
    })();

    const teacher = await prisma.user.create({
      data: {
        email,
        name: 'Returning Teacher',
        password: { create: createPassword(password) },
        memberships: {
          create: {
            organizationId: e2eContext.organizationId,
            role: 'TEACHER',
            schools: { connect: { id: e2eContext.schoolId } },
          },
        },
      },
      include: { memberships: true },
    });
    const membership = teacher.memberships[0]!;
    const priorClass = await prisma.class.create({
      data: {
        code: `RT${suffix}`.slice(0, 12),
        schoolYear: priorYear,
        period: '2nd',
        grade: '10th',
        title: 'Returning Teacher Class',
        schoolId: e2eContext.schoolId,
        teachers: { connect: { id: membership.id } },
      },
      select: { id: true },
    });

    try {
      await signIn(email, password);
      await page.goto('/app/my-classes');

      await expect(
        page.locator(`a[href="/app/my-classes/${priorClass.id}"]`)
      ).toBeVisible();

      await page.getByText('Settings', { exact: true }).click();
      await expect(page.getByTestId('school-year-scope')).toContainText(
        priorYear.replace('-', '–')
      );
    } finally {
      await prisma.class.delete({ where: { id: priorClass.id } });
      await prisma.orgMembership.delete({ where: { id: membership.id } });
      await prisma.user.delete({ where: { id: teacher.id } });
      await prisma.$disconnect();
    }
  });

  test('scopes teacher surfaces to the chosen year and leaves the student alone', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const priorYear = (() => {
      const start = Number(currentSchoolYear().slice(0, 4)) - 1;
      return `${start}-${start + 1}`;
    })();

    // A class from the year that just ended, with the same student on it.
    const lastYearClass = await prisma.class.create({
      data: {
        code: `LY${Date.now().toString().slice(-6)}`,
        schoolYear: priorYear,
        period: '6th',
        grade: '9th',
        schoolId: e2eContext.schoolId,
        teachers: { connect: { id: e2eContext.teacherMembershipId } },
        students: { connect: { id: e2eContext.membershipId } },
      },
      select: { id: true },
    });

    try {
      await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
      await page.goto('/app/my-classes');

      // The scope lives with the other global settings, not on the page.
      const openSettings = async () => {
        const control = page.getByTestId('school-year-scope');
        if (await control.isVisible().catch(() => false)) return;
        await page.getByText('Settings', { exact: true }).click();
        await expect(control).toBeVisible();
      };

      await openSettings();
      const scope = page.getByTestId('school-year-scope');
      await expect(scope).toContainText(currentSchoolYear().replace('-', '–'));

      // This year's class is here; last year's is not.
      await expect(
        page.locator(`a[href="/app/my-classes/${e2eContext.classId}"]`)
      ).toBeVisible();
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toHaveCount(0);

      // The dashboard is where a teacher lands, so it obeys the scope too.
      await page.goto('/app');
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toHaveCount(0);
      await page.goto('/app/my-classes');

      // Switching the scope brings the older class back — nothing was archived.
      await openSettings();
      await scope.click();
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().includes('/api/school-year') &&
            response.status() < 400
        ),
        page.getByRole('option', { name: 'All years' }).click(),
      ]);
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toBeVisible();

      // The scope is app-wide: the grading queue reads the same cookie.
      await page.goto('/app/documents');
      await openSettings();
      await expect(page.getByTestId('school-year-scope')).toContainText(
        'All years'
      );

      const currentYearLabel = currentSchoolYear().replace('-', '–');
      await page.getByTestId('school-year-scope').click();
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().includes('/api/school-year') &&
            response.status() < 400
        ),
        page.getByRole('option', { name: currentYearLabel }).click(),
      ]);

      await page.goto('/app/my-classes');
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toHaveCount(0);
    } finally {
      await prisma.class.delete({ where: { id: lastYearClass.id } });
      await prisma.$disconnect();
    }
  });

  test('a student lands on their latest year and can still reach the last one', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const priorYear = (() => {
      const start = Number(currentSchoolYear().slice(0, 4)) - 1;
      return `${start}-${start + 1}`;
    })();

    const lastYearClass = await prisma.class.create({
      data: {
        code: `LS${Date.now().toString().slice(-6)}`,
        schoolYear: priorYear,
        period: '7th',
        grade: '9th',
        schoolId: e2eContext.schoolId,
        teachers: { connect: { id: e2eContext.teacherMembershipId } },
        students: { connect: { id: e2eContext.membershipId } },
      },
      select: { id: true },
    });

    // A piece of the student's work that belongs to last year's class, so the
    // documents page can be checked for the same scoping the class list has.
    const lastYearAssignment = await prisma.classAssignment.create({
      data: {
        classId: lastYearClass.id,
        assignmentId: e2eContext.assignmentId,
      },
      select: { id: true },
    });
    const lastYearDocument = await prisma.document.create({
      data: {
        title: 'Last year essay',
        membership: { connect: { id: e2eContext.membershipId } },
        assignment: { connect: { id: e2eContext.assignmentId } },
        assignmentType: { connect: { id: e2eContext.assignmentTypeId } },
        classAssignment: { connect: { id: lastYearAssignment.id } },
      },
      select: { id: true },
    });

    try {
      await signIn(e2eContext.userEmail, 'johndoe');
      await page.goto('/app/my-classes');

      // No choice was made and none was asked for: this year's class shows.
      await expect(
        page.locator(`a[href="/app/my-classes/${e2eContext.classId}"]`)
      ).toBeVisible();
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toHaveCount(0);

      // The student's work is scoped the same way their classes are.
      await page.goto('/app/my-documents');
      await expect(page.getByText('Last year essay')).toHaveCount(0);

      // Last year is still there for a student who goes looking.
      await page.getByText('Settings', { exact: true }).click();
      const scope = page.getByTestId('school-year-scope');
      await expect(scope).toBeVisible();
      await scope.click();
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().includes('/api/school-year') &&
            response.status() < 400
        ),
        page.getByRole('option', { name: priorYear.replace('-', '–') }).click(),
      ]);

      await page.goto('/app/my-classes');
      await expect(
        page.locator(`a[href="/app/my-classes/${lastYearClass.id}"]`)
      ).toBeVisible();

      // And last year's work comes back with it.
      await page.goto('/app/my-documents');
      await expect(page.getByText('Last year essay')).toBeVisible();
    } finally {
      await prisma.document.delete({ where: { id: lastYearDocument.id } });
      await prisma.classAssignment.delete({
        where: { id: lastYearAssignment.id },
      });
      await prisma.class.delete({ where: { id: lastYearClass.id } });
      await prisma.$disconnect();
    }
  });

  test('teacher can recreate the same section in a new school year', async ({
    page,
    e2eContext,
    signIn,
  }) => {
    const prisma = createE2EPrismaClient();
    const suffix = Date.now().toString().slice(-8);
    const priorYear = (() => {
      const start = Number(currentSchoolYear().slice(0, 4)) - 1;
      return `${start}-${start + 1}`;
    })();
    const currentYear = currentSchoolYear();

    const priorClass = await prisma.class.create({
      data: {
        code: `TY${suffix}`.slice(0, 12),
        schoolYear: priorYear,
        period: '3',
        grade: '11',
        title: 'Theology III',
        schoolId: e2eContext.schoolId,
        teachers: { connect: { id: e2eContext.teacherMembershipId } },
      },
      select: { id: true },
    });

    try {
      await signIn(e2eContext.teacherEmail, 'teacher-e2e-password');
      await page.goto('/app/my-classes');

      await page.getByRole('button', { name: 'Create Class' }).first().click();
      await expect(page.getByTestId('class-school-year')).toContainText(
        currentYear.replace('-', '–')
      );

      await page.getByRole('combobox').filter({ hasText: /Grade|No grade/ }).click();
      await page.getByRole('option', { name: '11', exact: true }).click();
      await page.getByRole('combobox').filter({ hasText: /Period|No period/ }).click();
      await page.getByRole('option', { name: '3', exact: true }).click();
      await page.getByPlaceholder('AP English 11').fill('Theology III');
      await page.getByRole('button', { name: /^Create Class$/ }).click();

      await expect(
        page.getByRole('heading', { name: 'Theology III' })
      ).toBeVisible({ timeout: 15_000 });

      const created = await prisma.class.findMany({
        where: {
          schoolId: e2eContext.schoolId,
          schoolYear: currentYear,
          title: 'Theology III',
          period: '3',
          grade: '11',
          teachers: { some: { id: e2eContext.teacherMembershipId } },
        },
        select: { id: true },
      });
      expect(created.length).toBe(1);
    } finally {
      await prisma.class.deleteMany({
        where: {
          schoolId: e2eContext.schoolId,
          title: 'Theology III',
          period: '3',
          grade: '11',
          schoolYear: currentYear,
        },
      });
      await prisma.class.delete({ where: { id: priorClass.id } });
      await prisma.$disconnect();
    }
  });
});
