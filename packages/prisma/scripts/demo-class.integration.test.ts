import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { PrismaClient } from '../generated/prisma';
import { PrismaPg } from '@prisma/adapter-pg';
import { demoClassSeedAllowed, seedDemoClass } from './seed-demo-class';
import { artworkMd5 } from './assignment-type-artwork';
import { DEMO_TILE_ART, readDemoTileArt } from './demo-tile-art';
import {
  DEMO_CLASS,
  DEMO_CLASS_AUTO_STUDENTS,
  DEMO_CLASS_STUDENTS,
  DEMO_CLASS_TEACHER,
} from '../../../services/web-app/app/dev-panel/demo-class/demo-class-roster';
import { FREE_CLASSROOM_ASSIGNMENT_KINDS } from '../../../services/web-app/app/domain/free-tier/free-classroom-assignment-kinds';
import {
  applyDemoClassForNewClassAssignments,
  demoClassDefaultDeps,
  ensureDemoClass,
  fillDemoClassAssignment,
  type DemoClassDeps,
} from '../../../services/web-app/app/dev-panel/demo-class/demo-class.server';

/**
 * Real Postgres, seeded with seed-local-dev (it needs local-dev-org and North
 * Ridge High). The writer and the Grading Assistant are stand-ins, so no AI
 * call is made; grading records what the real route records.
 */

const DB = process.env.DATABASE_URL;

function buildClient() {
  if (!DB) throw new Error('DATABASE_URL is required');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: DB, ssl: false }) });
}

const AUTO_EMAILS = DEMO_CLASS_AUTO_STUDENTS.map((student) => student.email);

describe('demo class (real Postgres)', () => {
  const prisma = buildClient();
  const writes: string[] = [];
  const grades: string[] = [];
  const deps: DemoClassDeps = {
    enabled: () => true,
    write: async ({ message }) => {
      writes.push(message);
      const draft = message.includes('has NOT finished');
      return draft
        ? 'I think the answer is that the character'
        : 'My first paragraph makes a claim.\n\nMy second paragraph backs it up.';
    },
    grade: async ({ submissionId, teacherMembershipId }) => {
      grades.push(submissionId);
      await prisma.submission.update({
        where: { id: submissionId },
        data: {
          gradedAt: new Date(),
          gradedByMembershipId: teacherMembershipId,
          numericPercentage: 80,
          letterGrade: 'B',
        },
      });
      return true;
    },
    sleep: async () => {},
    log: () => {},
  };

  async function demoClass() {
    return prisma.class.findFirstOrThrow({
      where: { code: DEMO_CLASS.code, school: { organizationId: 'local-dev-org' } },
      select: {
        id: true,
        students: { select: { user: { select: { email: true, name: true } } } },
        teachers: { select: { user: { select: { email: true, name: true } } } },
      },
    });
  }

  async function workFor(classAssignmentId: string) {
    return prisma.document.findMany({
      where: { classAssignmentId, deletedAt: null },
      select: {
        text: true,
        membership: { select: { user: { select: { email: true } } } },
        submissions: { select: { gradedAt: true, releasedAt: true } },
      },
    });
  }

  /**
   * Graded submissions cannot be deleted (their activity log is immutable),
   * so a finished run moves its class out of the way instead: archived, with
   * a different code, and the next seed builds a fresh one.
   */
  async function retireDemoClass() {
    await prisma.class.updateMany({
      where: { code: DEMO_CLASS.code, school: { organizationId: 'local-dev-org' } },
      data: { code: `${DEMO_CLASS.code}-test-${Date.now()}`, isArchived: true },
    });
  }

  beforeAll(retireDemoClass);

  afterAll(async () => {
    await retireDemoClass();
    await prisma.$disconnect();
  });

  test('skips PR preview databases only', () => {
    expect(demoClassSeedAllowed('postgresql://u:p@127.0.0.1:5432/yawp_demo')).toBe(true);
    expect(demoClassSeedAllowed('postgresql://u:p@127.0.0.1:5432/yawp_dev')).toBe(true);
    expect(demoClassSeedAllowed('postgresql://u:p@127.0.0.1:5432/yawp_pr_1071')).toBe(false);
  });

  test('seeds the teacher and twenty students with logins, twice without duplicates', async () => {
    await seedDemoClass(prisma);
    await seedDemoClass(prisma);
    const klass = await demoClass();
    expect(klass.teachers.map((t) => t.user.name)).toContain(DEMO_CLASS_TEACHER.name);
    expect(klass.students).toHaveLength(20);
    const users = await prisma.user.findMany({
      where: { email: { in: DEMO_CLASS_STUDENTS.map((s) => s.email) } },
      select: { password: { select: { hash: true } }, simulatedForClassId: true },
    });
    expect(users).toHaveLength(20);
    // Real logins, so "Sign in as" lists them (it hides simulated users).
    expect(users.every((u) => u.password?.hash && !u.simulatedForClassId)).toBe(true);
  });

  test("puts production's 5-Paragraph rubric on the type, once", async () => {
    const type = await prisma.assignmentType.findUniqueOrThrow({
      where: { kind: 'five_paragraph_essay' },
      select: { rubricJson: true, gradingPromptConfigJson: true },
    });
    const categories = (type.rubricJson as { categories: Array<{ label: string; weight: number }> })
      .categories;
    expect(categories.map((c) => [c.label, c.weight])).toEqual([
      ['Thesis and Focus', 0.2],
      ['Support and Explanation', 0.35],
      ['Organization', 0.25],
      ['Conventions', 0.2],
    ]);
    expect(JSON.stringify(type.gradingPromptConfigJson)).not.toContain('legacy_thesis_driven_essay');
    // Already on the real rubric, so a rerun leaves it alone.
    expect(await seedDemoClass(prisma)).toMatchObject({ fiveParagraphRubricApplied: false });
  });

  test('puts the gallery card art on every demo tile, once', async () => {
    for (const [kind, art] of Object.entries(DEMO_TILE_ART)) {
      const image = await prisma.assignmentTypeImage.findFirstOrThrow({
        where: { assignmentType: { kind } },
        select: { blob: true, altText: true },
      });
      expect([kind, artworkMd5(image.blob)]).toEqual([kind, artworkMd5(readDemoTileArt(art.file))]);
      expect(image.altText).toBe(art.altText);
    }
    // Already on the gallery art, so a rerun changes nothing.
    expect(await seedDemoClass(prisma)).toMatchObject({ tileArtChanged: [] });
  });

  test('scopes Brian Teacher to the free-tier types plus Short Response', async () => {
    const membership = await prisma.orgMembership.findFirstOrThrow({
      where: { user: { email: DEMO_CLASS_TEACHER.email } },
      select: {
        assignmentTypesCustomized: true,
        assignmentTypeAssignments: {
          select: { assignmentType: { select: { kind: true, title: true } } },
        },
      },
    });
    expect(membership.assignmentTypesCustomized).toBe(true);
    const kinds = membership.assignmentTypeAssignments.map((a) => a.assignmentType.kind);
    // seed-local-dev has no AP Lang types, so the list is the free-tier
    // bundle and Short Response.
    expect(new Set(kinds)).toEqual(new Set([...FREE_CLASSROOM_ASSIGNMENT_KINDS, 'daily_pages']));
    const titles = membership.assignmentTypeAssignments.map((a) => a.assignmentType.title);
    expect(titles.some((title) => title.includes('GBA 300'))).toBe(false);
  });

  test('the first dashboard visit builds the starter set: all submitted, 13 graded and released', async () => {
    const teacher = await prisma.user.findUniqueOrThrow({
      where: { email: DEMO_CLASS_TEACHER.email },
      select: { id: true },
    });
    await ensureDemoClass({ userId: teacher.id }, deps);
    const klass = await demoClass();
    const classAssignments = await prisma.classAssignment.findMany({
      where: { classId: klass.id },
      select: { id: true, assignment: { select: { assignmentType: { select: { kind: true } } } } },
    });
    const kinds = classAssignments.map((ca) => ca.assignment.assignmentType.kind);
    // One of each free-tier type and Short Response, and nothing else.
    expect(new Set(kinds)).toEqual(new Set([...FREE_CLASSROOM_ASSIGNMENT_KINDS, 'daily_pages']));
    expect(new Set(kinds).size).toBe(kinds.length);

    for (const { id } of classAssignments) {
      const docs = await workFor(id);
      const emails = docs.map((d) => d.membership?.user.email);
      // The fifteen auto students and nobody else.
      expect(new Set(emails)).toEqual(new Set(AUTO_EMAILS));
      const submitted = docs.filter((d) => d.submissions.length > 0);
      expect(submitted).toHaveLength(15);
      expect(docs.filter((d) => d.submissions[0]?.gradedAt)).toHaveLength(13);
      expect(docs.filter((d) => d.submissions[0]?.releasedAt)).toHaveLength(13);
      expect(docs.every((d) => d.text?.trim())).toBe(true);
    }
    expect(grades).toHaveLength(classAssignments.length * 13);

    // A second visit finds nothing to do: no writes, no grading.
    const before = writes.length;
    const gradedBefore = grades.length;
    await ensureDemoClass({ userId: teacher.id }, deps);
    expect(writes.length).toBe(before);
    expect(grades.length).toBe(gradedBefore);
  });

  test('a new assignment: fifteen submit, thirteen graded and released, two wait', async () => {
    const klass = await demoClass();
    const type = await prisma.assignmentType.findFirstOrThrow({
      where: { kind: 'five_paragraph_essay', archivedAt: null },
      select: { id: true },
    });
    const assignment = await prisma.assignment.create({
      data: {
        assignmentTypeId: type.id,
        title: 'Another five-paragraph essay',
        prompt: 'Write about a character who changes.',
        classAssignments: { create: { classId: klass.id } },
      },
      select: { id: true, classAssignments: { select: { id: true } } },
    });
    const gradedBefore = grades.length;
    const running = await applyDemoClassForNewClassAssignments(
      { classIds: [klass.id], assignmentId: assignment.id },
      deps
    );
    await Promise.all(running);
    const docs = await workFor(assignment.classAssignments[0]!.id);
    expect(docs).toHaveLength(15);
    expect(docs.filter((d) => d.submissions.length > 0)).toHaveLength(15);
    expect(docs.filter((d) => d.submissions[0]?.releasedAt)).toHaveLength(13);
    expect(docs.filter((d) => !d.submissions[0]?.gradedAt)).toHaveLength(2);
    expect(grades.length).toBe(gradedBefore + 13);
    expect(writes.at(-1)).toContain('Write about a character who changes.');

    // Running it again (a second trigger) adds nothing.
    const again = await fillDemoClassAssignment(
      { classAssignmentId: assignment.classAssignments[0]!.id, mode: 'live' },
      deps
    );
    expect(again.written).toBe(0);
  });

  test('a dashboard visit brings older work up to the rule and leaves editable students alone', async () => {
    const klass = await demoClass();
    const teacher = await prisma.orgMembership.findFirstOrThrow({
      where: { user: { email: DEMO_CLASS_TEACHER.email } },
      select: { id: true, userId: true },
    });
    const type = await prisma.assignmentType.findFirstOrThrow({
      where: { kind: 'five_paragraph_essay', archivedAt: null },
      select: { id: true },
    });
    const assignment = await prisma.assignment.create({
      data: {
        assignmentTypeId: type.id,
        title: 'Built before the rule',
        prompt: 'Old prompt.',
        classAssignments: { create: { classId: klass.id } },
      },
      select: { id: true, assignmentTypeId: true, classAssignments: { select: { id: true } } },
    });
    const classAssignmentId = assignment.classAssignments[0]!.id;
    const members = await prisma.orgMembership.findMany({
      where: { classesAsStudent: { some: { id: klass.id } } },
      select: { id: true, user: { select: { email: true } } },
    });
    const auto = members.filter((m) => AUTO_EMAILS.includes(m.user.email));
    const editable = members.find((m) => !AUTO_EMAILS.includes(m.user.email))!;
    // The old live fill: twelve waiting for grading, one graded but not
    // released, two drafts. Plus one editable student who submitted.
    for (const [i, member] of [...auto, editable].entries()) {
      const draft = i >= 13 && i < 15;
      await prisma.document.create({
        data: {
          membershipId: member.id,
          text: draft ? 'Half a draft' : 'Old full essay.',
          html: '<p>x</p>',
          title: 'Built before the rule',
          assignmentTypeId: assignment.assignmentTypeId,
          assignmentId: assignment.id,
          classAssignmentId,
          ...(draft
            ? {}
            : {
                submissions: {
                  create: {
                    title: 'Built before the rule',
                    text: 'Old full essay.',
                    html: '<p>x</p>',
                    submittedAt: new Date(),
                    ...(i === 12 ? { gradedAt: new Date(), gradedByMembershipId: teacher.id } : {}),
                  },
                },
              }),
        },
      });
    }

    await ensureDemoClass({ userId: teacher.userId }, deps);
    const docs = await workFor(classAssignmentId);
    const autoDocs = docs.filter((d) => AUTO_EMAILS.includes(d.membership!.user.email));
    expect(autoDocs.filter((d) => d.submissions.length > 0)).toHaveLength(15);
    expect(autoDocs.filter((d) => d.submissions[0]?.releasedAt)).toHaveLength(13);
    expect(autoDocs.filter((d) => !d.submissions[0]?.gradedAt)).toHaveLength(2);
    const editableDoc = docs.find((d) => d.membership!.user.email === editable.user.email)!;
    expect(editableDoc.submissions[0]?.gradedAt ?? null).toBeNull();
    expect(editableDoc.text).toBe('Old full essay.');
  });

  test('grades through the real Grading Assistant route as the teacher', async () => {
    const klass = await demoClass();
    const docs = await prisma.document.findMany({
      where: {
        classAssignment: { classId: klass.id },
        submissions: { some: { gradedAt: null } },
      },
      select: { submissions: { where: { gradedAt: null }, select: { id: true }, take: 1 } },
      take: 1,
    });
    const submissionId = docs[0]!.submissions[0]!.id;
    const teacher = await prisma.orgMembership.findFirstOrThrow({
      where: { user: { email: DEMO_CLASS_TEACHER.email } },
      select: { id: true, userId: true },
    });
    const sessionsBefore = await prisma.session.count({ where: { userId: teacher.userId } });
    // Without a model key, local development grades with the route's
    // deterministic fixture: the same route, rubric, and writes, no AI call.
    const env = process.env.NODE_ENV;
    const key = process.env.ANTHROPIC_API_KEY;
    process.env.NODE_ENV = 'development';
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const ok = await demoClassDefaultDeps.grade({
        teacherUserId: teacher.userId,
        teacherMembershipId: teacher.id,
        submissionId,
      });
      expect(ok).toBe(true);
    } finally {
      process.env.NODE_ENV = env;
      if (key !== undefined) process.env.ANTHROPIC_API_KEY = key;
    }
    const graded = await prisma.submission.findUniqueOrThrow({
      where: { id: submissionId },
      select: { gradedAt: true, gradedByMembershipId: true },
    });
    expect(graded.gradedAt).not.toBeNull();
    expect(graded.gradedByMembershipId).toBe(teacher.id);
    // The stand-in session is gone afterwards.
    expect(await prisma.session.count({ where: { userId: teacher.userId } })).toBe(sessionsBefore);
  });

  test('a class holding work of another type is archived and BRIAN9 starts fresh', async () => {
    const before = await demoClass();
    const act = await prisma.assignmentType.findFirstOrThrow({
      where: { kind: 'act_writing', archivedAt: null },
      select: { id: true },
    });
    await prisma.assignment.create({
      data: {
        assignmentTypeId: act.id,
        title: 'ACT left over from the first starter set',
        prompt: 'Public libraries.',
        classAssignments: { create: { classId: before.id } },
      },
    });

    const result = await seedDemoClass(prisma);
    expect(result).toMatchObject({ retiredOldClass: true });
    const old = await prisma.class.findUniqueOrThrow({
      where: { id: before.id },
      select: { isArchived: true, code: true },
    });
    expect(old.isArchived).toBe(true);
    expect(old.code).not.toBe(DEMO_CLASS.code);
    const fresh = await demoClass();
    expect(fresh.id).not.toBe(before.id);
    expect(fresh.students).toHaveLength(20);
    expect(await prisma.classAssignment.count({ where: { classId: fresh.id } })).toBe(0);

    // The fresh class holds nothing off-list, so a rerun leaves it alone.
    expect(await seedDemoClass(prisma)).toMatchObject({ retiredOldClass: false });
    expect((await demoClass()).id).toBe(fresh.id);
  });

  test('does nothing when the dev panel runtime is off', async () => {
    const teacher = await prisma.user.findUniqueOrThrow({
      where: { email: DEMO_CLASS_TEACHER.email },
      select: { id: true },
    });
    const before = writes.length;
    await ensureDemoClass({ userId: teacher.id }, { ...deps, enabled: () => false });
    expect(writes.length).toBe(before);
  });
});
