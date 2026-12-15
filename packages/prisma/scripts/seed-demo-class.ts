/* eslint-disable no-console */
/**
 * Brian Teacher's demo class (Brian, Dec 10 2026): the teacher, one English 9
 * class, and twenty students who can all be signed into from the dev panel.
 *
 * People only. The assignments and student work are made by the web app the
 * first time Brian Teacher opens the dashboard (it needs the AI key and the
 * real Grading Assistant, which this toolbox has neither of). See
 * services/web-app/app/dev-panel/demo-class/.
 *
 * Brian Teacher's assignment types are scoped to his membership: the
 * free-tier bundle, Short Response, and the AP types being built
 * (DEMO_CLASS_TEACHER_TYPE_KINDS).
 * A class still holding work of any other type (the first starter set had
 * an ACT assignment) is archived under a new code, and a fresh BRIAN9 is
 * made in its place, so his next dashboard visit builds the starter set again.
 *
 * Idempotent: a rerun finds everyone by email and changes nothing. It runs on
 * the demo database and local dev databases only, never on PR previews (each
 * would get 21 extra people) and never anywhere that is not local Postgres.
 *
 *   bun run --cwd packages/prisma seed-demo-class
 */
import type { PrismaClient } from '../generated/prisma';
import { createPassword } from './utils';
import { applyDemoTileArt } from './demo-tile-art';
import {
  assertLocalSeedTarget,
  createPrismaClient,
} from './local-dev/connection';
import {
  DEMO_CLASS,
  DEMO_CLASS_ORG_ID,
  DEMO_CLASS_PASSWORD,
  DEMO_CLASS_SCHOOL_NAME,
  DEMO_CLASS_STUDENTS,
  DEMO_CLASS_TEACHER,
  DEMO_CLASS_TEACHER_TYPE_KINDS,
} from '../../../services/web-app/app/dev-panel/demo-class/demo-class-roster.ts';
import {
  DEMO_FIVE_PARAGRAPH_CALIBRATION_NOTES,
  DEMO_FIVE_PARAGRAPH_PROMPT_CONFIG,
  DEMO_FIVE_PARAGRAPH_RUBRIC,
  DEMO_FIVE_PARAGRAPH_SCORING_SCALE,
  THESIS_FALLBACK_CATEGORY_KEY,
} from '../../../services/web-app/app/dev-panel/demo-class/demo-five-paragraph-rubric.ts';
import { currentSchoolYear } from '../../../services/web-app/app/utils/school-year.ts';
import { logScriptError } from '../../../services/web-app/app/utils/log-script-error.server';

const PR_PREVIEW_DATABASE_NAME = /^yawp_pr_[0-9]+$/;

export function demoClassSeedAllowed(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl?.trim()) return false;
  try {
    const normalized = databaseUrl.replace(/^postgres:/, 'postgresql:');
    const databaseName =
      new URL(normalized).pathname.replace(/^\//, '').split('/')[0] ?? '';
    return !PR_PREVIEW_DATABASE_NAME.test(databaseName);
  } catch {
    return false;
  }
}

async function ensureUser(
  prisma: PrismaClient,
  params: { email: string; name: string; role: 'TEACHER' | 'STUDENT' }
) {
  const user =
    (await prisma.user.findUnique({
      where: { email: params.email },
      select: { id: true },
    })) ??
    (await prisma.user.create({
      data: {
        email: params.email,
        name: params.name,
        emailVerifiedAt: new Date(),
        termsAcceptedAt: new Date(),
        password: { create: createPassword(DEMO_CLASS_PASSWORD) },
      },
      select: { id: true },
    }));
  await prisma.user.update({
    where: { id: user.id },
    data: { name: params.name },
  });
  const membership = await prisma.orgMembership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: DEMO_CLASS_ORG_ID,
      },
    },
    update: { isActive: true },
    create: {
      userId: user.id,
      organizationId: DEMO_CLASS_ORG_ID,
      role: params.role,
      isActive: true,
    },
    select: { id: true },
  });
  return { userId: user.id, membershipId: membership.id };
}

/**
 * Saves Brian Teacher's own list of assignment types: the platform types
 * whose kind is on DEMO_CLASS_TEACHER_TYPE_KINDS. His membership is marked
 * customized, which the type picker and dashboard honor ahead of the school
 * and org lists. With none of those types on the database (a bare local
 * seed) he is left on the school's list rather than given nothing.
 */
export async function scopeDemoTeacherAssignmentTypes(
  prisma: PrismaClient,
  membershipId: string
) {
  const types = await prisma.assignmentType.findMany({
    where: {
      kind: { in: [...DEMO_CLASS_TEACHER_TYPE_KINDS] },
      archivedAt: null,
      ownerOrgId: null,
    },
    select: { id: true },
  });
  const typeIds = types.map((type) => type.id);
  if (typeIds.length === 0) return typeIds;
  await prisma.$transaction([
    prisma.teacherAssignmentType.deleteMany({
      where: { membershipId, assignmentTypeId: { notIn: typeIds } },
    }),
    prisma.teacherAssignmentType.createMany({
      data: typeIds.map((assignmentTypeId) => ({ membershipId, assignmentTypeId })),
      skipDuplicates: true,
    }),
    prisma.orgMembership.update({
      where: { id: membershipId },
      data: { assignmentTypesCustomized: true },
    }),
  ]);
  return typeIds;
}

/**
 * Gives the 5-Paragraph Essay production's own rubric (Brian, Dec 14 2026)
 * in place of the Thesis-Driven Essay fallback the bundle seed wrote. Only a
 * type still on that fallback (or with no rubric) is changed, so a rubric
 * someone edits by hand on demo is left alone.
 */
export async function applyDemoFiveParagraphRubric(prisma: PrismaClient) {
  const type = await prisma.assignmentType.findUnique({
    where: { kind: 'five_paragraph_essay' },
    select: { id: true, rubricJson: true },
  });
  if (!type) return false;
  const categories = (type.rubricJson as { categories?: Array<{ key?: string }> } | null)
    ?.categories;
  const onFallback =
    !categories ||
    categories.some((category) => category.key === THESIS_FALLBACK_CATEGORY_KEY);
  if (!onFallback) return false;
  await prisma.assignmentType.update({
    where: { id: type.id },
    data: {
      rubricId: null,
      scoringScaleJson: DEMO_FIVE_PARAGRAPH_SCORING_SCALE,
      rubricJson: DEMO_FIVE_PARAGRAPH_RUBRIC,
      gradingPromptConfigJson: DEMO_FIVE_PARAGRAPH_PROMPT_CONFIG,
      gradingCalibrationNotes: DEMO_FIVE_PARAGRAPH_CALIBRATION_NOTES,
    },
  });
  return true;
}

/**
 * Graded work can't be deleted (its activity log is immutable), so a class
 * holding assignments of a type Brian Teacher no longer has is moved out of
 * the way instead: archived, under a code that frees BRIAN9 for a new class.
 */
async function retireClassWithOtherTypes(
  prisma: PrismaClient,
  params: { schoolId: string; allowedTypeIds: string[] }
) {
  if (params.allowedTypeIds.length === 0) return false;
  const klass = await prisma.class.findFirst({
    where: {
      schoolId: params.schoolId,
      code: DEMO_CLASS.code,
      classAssignments: {
        some: {
          assignment: { assignmentTypeId: { notIn: params.allowedTypeIds } },
        },
      },
    },
    select: { id: true },
  });
  if (!klass) return false;
  await prisma.class.update({
    where: { id: klass.id },
    data: {
      code: `${DEMO_CLASS.code}-OLD-${Date.now()}`,
      isArchived: true,
    },
  });
  return true;
}

export async function seedDemoClass(prisma: PrismaClient) {
  const organization = await prisma.organization.findUnique({
    where: { id: DEMO_CLASS_ORG_ID },
    select: { id: true },
  });
  if (!organization) return { skipped: 'no_demo_org' as const };
  const school = await prisma.school.findFirst({
    where: { organizationId: DEMO_CLASS_ORG_ID, name: DEMO_CLASS_SCHOOL_NAME },
    select: { id: true },
  });
  if (!school) return { skipped: 'no_demo_school' as const };

  const teacher = await ensureUser(prisma, {
    ...DEMO_CLASS_TEACHER,
    role: 'TEACHER',
  });
  await prisma.orgMembership.update({
    where: { id: teacher.membershipId },
    data: { schools: { connect: { id: school.id } } },
  });
  const fiveParagraphRubricApplied = await applyDemoFiveParagraphRubric(prisma);
  const tileArtChanged = await applyDemoTileArt(prisma);
  const allowedTypeIds = await scopeDemoTeacherAssignmentTypes(
    prisma,
    teacher.membershipId
  );
  const retiredOldClass = await retireClassWithOtherTypes(prisma, {
    schoolId: school.id,
    allowedTypeIds,
  });

  const klass =
    (await prisma.class.findFirst({
      where: { schoolId: school.id, code: DEMO_CLASS.code },
      select: { id: true },
    })) ??
    (await prisma.class.create({
      data: {
        schoolId: school.id,
        code: DEMO_CLASS.code,
        title: DEMO_CLASS.title,
        grade: DEMO_CLASS.grade,
        period: DEMO_CLASS.period,
        schoolYear: currentSchoolYear(),
        cardGradientKey: 'indigo-purple-pink',
        teachers: { connect: { id: teacher.membershipId } },
      },
      select: { id: true },
    }));
  await prisma.class.update({
    where: { id: klass.id },
    data: {
      isArchived: false,
      teachers: { connect: { id: teacher.membershipId } },
    },
  });

  for (const student of DEMO_CLASS_STUDENTS) {
    const { membershipId } = await ensureUser(prisma, {
      email: student.email,
      name: student.name,
      role: 'STUDENT',
    });
    await prisma.class.update({
      where: { id: klass.id },
      data: { students: { connect: { id: membershipId } } },
    });
  }

  return {
    classId: klass.id,
    teacherEmail: DEMO_CLASS_TEACHER.email,
    students: DEMO_CLASS_STUDENTS.length,
    assignmentTypes: allowedTypeIds.length,
    retiredOldClass,
    fiveParagraphRubricApplied,
    tileArtChanged,
  };
}

if (import.meta.main) {
  assertLocalSeedTarget();
  if (!demoClassSeedAllowed()) {
    console.log('Demo class seed skipped: PR preview database.');
    process.exit(0);
  }
  const prisma = createPrismaClient();
  try {
    const result = await seedDemoClass(prisma);
    console.log('Demo class seed:', JSON.stringify(result));
  } catch (error) {
    logScriptError(error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
