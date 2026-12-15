import { randomUUID } from 'node:crypto';
import type { Prisma } from '@app/prisma';
import { authSessionStorage } from '~/cookie-session-storages/authentication.server';
import { setMembershipId } from '~/cookies/membership-id.server';
import { DEFAULT_ANTHROPIC_MODEL } from '~/config/default-anthropic-model';
import { parseAssignmentExitTicket } from '~/utils/assignment-exit-ticket.server';
import { SOLO_COLLABORATION_SETTINGS } from '~/domain/assignments/collaboration';
import { defaultPointValueForNewAssignment } from '~/domain/assignments/new-assignment-defaults';
import { DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL } from '~/domain/grading/grading-assistant-strictness';
import { buildAssignmentModuleSessionCreateData } from '~/domain/documents.server';
import { isAssignmentTypeAvailableForEveryScope } from '~/utils/assignment-type-access.server';
import { getSessionExpirationDate, sessionKey } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { getLLMCompletion } from '~/utils/getLLMCompletion';
import { isDevPanelRuntimeEnabled } from '../dev-panel-runtime.server';
import {
  DEMO_CLASS,
  DEMO_CLASS_AUTO_STUDENTS,
  DEMO_CLASS_TEACHER,
  demoClassAutoStudentByEmail,
  isDemoClassTeacherEmail,
} from './demo-class-roster';
import {
  DEMO_CLASS_NEEDS_GRADING_COUNT,
  DEMO_CLASS_STARTER_ASSIGNMENTS,
  DEMO_CLASS_WRITER_SYSTEM_PROMPT,
  buildDemoClassWriterMessage,
  demoClassTextToDocument,
  planDemoClassStates,
  type DemoClassFillMode,
  type DemoClassStarterAssignment,
  type DemoClassStudentState,
} from './demo-class-plan';

/**
 * Brian Teacher's demo class: the fifteen auto students write real work for
 * every assignment; all but two come back graded and released.
 *
 * Runs only where the dev panel runs (demo, PR previews, local dev). Never in
 * production: every entry point checks `isDevPanelRuntimeEnabled` first, and
 * the students it writes for are `@yawp.local` seed accounts that do not exist
 * there anyway.
 */

const AUTO_EMAILS = DEMO_CLASS_AUTO_STUDENTS.map((student) => student.email);
const WRITER_CONCURRENCY = 4;
const WRITER_MAX_TOKENS = 3_000;
/** The grading limit is 6 a minute per teacher; stay just under it. */
const GRADE_SPACING_MS = 11_000;
const GRADE_MAX_ATTEMPTS = 3;
/** An empty placeholder this old is treated as a failed write and retried. */
const STALE_PLACEHOLDER_MS = 10 * 60 * 1000;

export type DemoClassDeps = {
  enabled: () => boolean;
  write: (params: {
    system: string;
    message: string;
    organizationId: string;
    classId: string;
  }) => Promise<string>;
  grade: (params: {
    teacherUserId: string;
    teacherMembershipId: string;
    submissionId: string;
  }) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
  log: (message: string, detail?: unknown) => void;
};

function resolveWriterModel(env: Record<string, string | undefined> = process.env) {
  const configured = env.AI_MODEL?.trim();
  return configured && configured.includes('claude')
    ? configured
    : DEFAULT_ANTHROPIC_MODEL;
}

async function writeWithClaude(params: {
  system: string;
  message: string;
  organizationId: string;
  classId: string;
}) {
  return getLLMCompletion({
    model: resolveWriterModel(),
    system: params.system,
    messages: [{ role: 'user', content: params.message }],
    temperature: 1,
    maxTokens: WRITER_MAX_TOKENS,
    logPayload: 'metadata-only',
    attribution: {
      organizationId: params.organizationId,
      membershipId: null,
      classId: params.classId,
      route: 'dev-panel/demo-class',
      requestId: randomUUID(),
    },
  });
}

type RouteResult = {
  status: number;
  body: { success?: boolean; retryAfterSeconds?: number } | null;
};

async function readRouteResult(result: unknown): Promise<RouteResult> {
  if (result instanceof Response) {
    const body = await result.json().catch(() => null);
    return { status: result.status, body };
  }
  if (
    result &&
    typeof result === 'object' &&
    'data' in result &&
    'init' in result
  ) {
    const init = (result as { init?: { status?: number } | null }).init;
    return {
      status: init?.status ?? 200,
      body: (result as { data: RouteResult['body'] }).data,
    };
  }
  return { status: 200, body: result as RouteResult['body'] };
}

/**
 * Runs the real Grading Assistant on one submission, as the teacher would by
 * pressing its button: same route, same rubric, same limits. A short-lived
 * session stands in for the teacher's browser and is deleted afterwards.
 */
async function gradeWithAssistant(params: {
  teacherUserId: string;
  teacherMembershipId: string;
  submissionId: string;
}) {
  const session = await prisma.session.create({
    data: {
      userId: params.teacherUserId,
      expirationDate: getSessionExpirationDate(),
    },
    select: { id: true },
  });
  try {
    const authSession = await authSessionStorage.getSession();
    authSession.set(sessionKey, session.id);
    const authCookie = (await authSessionStorage.commitSession(authSession)).split(';')[0];
    const membershipCookie = (await setMembershipId(params.teacherMembershipId)).split(';')[0];
    const { action } = await import('~/routes/api.domain.grade-essay-ai/route');
    const body = new FormData();
    body.set('submissionId', params.submissionId);
    for (let attempt = 1; attempt <= GRADE_MAX_ATTEMPTS; attempt++) {
      const request = new Request('http://localhost/api/domain/grade-essay-ai', {
        method: 'POST',
        body,
        headers: { cookie: `${authCookie}; ${membershipCookie}` },
      });
      const result = await readRouteResult(
        await action({ request, params: {}, context: {} } as never)
      );
      if (result.status === 429 && attempt < GRADE_MAX_ATTEMPTS) {
        const waitSeconds = Math.min(600, result.body?.retryAfterSeconds ?? 60);
        await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
        continue;
      }
      return result.status < 400 && result.body?.success !== false;
    }
    return false;
  } finally {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
  }
}

export const demoClassDefaultDeps: DemoClassDeps = {
  enabled: () => isDevPanelRuntimeEnabled(),
  write: writeWithClaude,
  grade: gradeWithAssistant,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (message, detail) => {
    // eslint-disable-next-line no-console
    console.warn(`[demo-class] ${message}`, detail ?? '');
  },
};

const inFlight = new Set<string>();
let starterSetRunning = false;
let repairRunning = false;

async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>
) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]!;
      await work(item);
    }
  });
  await Promise.all(workers);
}

async function loadFillContext(classAssignmentId: string) {
  return prisma.classAssignment.findUnique({
    where: { id: classAssignmentId },
    select: {
      id: true,
      classId: true,
      assignmentId: true,
      class: {
        select: {
          school: { select: { organizationId: true } },
          teachers: {
            where: { user: { email: DEMO_CLASS_TEACHER.email } },
            select: { id: true, userId: true },
            take: 1,
          },
          students: {
            where: { user: { email: { in: AUTO_EMAILS } } },
            select: { id: true, user: { select: { email: true } } },
          },
        },
      },
      assignment: {
        select: {
          title: true,
          prompt: true,
          assignmentTypeId: true,
          assignmentType: {
            select: {
              title: true,
              kind: true,
              assignmentModules: {
                where: { deletedAt: null },
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  title: true,
                  instructions: {
                    orderBy: { position: 'asc' },
                    select: { id: true, prompt: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

type FillContext = NonNullable<Awaited<ReturnType<typeof loadFillContext>>>;

function stepsForContext(context: FillContext) {
  return (context.assignment.assignmentType?.assignmentModules ?? []).flatMap((module) => [
    module.title,
    ...module.instructions.map((instruction) => instruction.prompt),
  ]);
}

async function findExistingDocument(membershipId: string, classAssignmentId: string) {
  return prisma.document.findFirst({
    where: {
      membershipId,
      classAssignmentId,
      deletedAt: null,
      archivedAt: null,
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      text: true,
      createdAt: true,
      submissions: { select: { id: true }, take: 1 },
    },
  });
}

async function writeOneStudent(params: {
  context: FillContext;
  membershipId: string;
  email: string;
  state: DemoClassStudentState;
  deps: DemoClassDeps;
}): Promise<{ submissionId: string | null } | null> {
  const { context, deps } = params;
  const student = demoClassAutoStudentByEmail(params.email);
  if (!student) return null;

  const existing = await findExistingDocument(params.membershipId, context.id);
  const stalePlaceholder =
    existing &&
    !existing.text?.trim() &&
    existing.submissions.length === 0 &&
    Date.now() - existing.createdAt.getTime() > STALE_PLACEHOLDER_MS;
  // A draft left from before every auto student submitted (Dec 15 2026) is
  // finished and submitted now.
  const leftoverDraft =
    existing &&
    Boolean(existing.text?.trim()) &&
    existing.submissions.length === 0 &&
    params.state !== 'in_progress';
  if (existing && !stalePlaceholder && !leftoverDraft) return null;

  const title = context.assignment.title || 'Untitled';
  // The placeholder goes in first, so the class page shows the student as
  // started while the writing comes back, and a second trigger skips them.
  const documentId =
    existing?.id ??
    (
      await prisma.document.create({
        data: {
          membershipId: params.membershipId,
          text: '',
          html: '',
          title,
          assignmentTypeId: context.assignment.assignmentTypeId,
          assignmentId: context.assignmentId,
          classAssignmentId: context.id,
          assignmentModuleSessions: {
            create: buildAssignmentModuleSessionCreateData(
              context.assignment.assignmentType?.assignmentModules ?? []
            ),
          },
        },
        select: { id: true },
      })
    ).id;

  const raw = await deps.write({
    system: DEMO_CLASS_WRITER_SYSTEM_PROMPT,
    message: buildDemoClassWriterMessage({
      student,
      assignmentTypeTitle: context.assignment.assignmentType?.title ?? null,
      assignmentTitle: context.assignment.title,
      prompt: context.assignment.prompt,
      steps: stepsForContext(context),
      draft: params.state === 'in_progress',
    }),
    organizationId: context.class.school.organizationId,
    classId: context.classId,
  });
  const content = demoClassTextToDocument(raw);
  if (!content.text) throw new Error('empty_student_text');

  await prisma.document.update({
    where: { id: documentId },
    data: { text: content.text, html: content.html, title },
  });
  if (params.state === 'in_progress') return { submissionId: null };

  const submission = await prisma.submission.create({
    data: {
      documentId,
      title,
      text: content.text,
      html: content.html,
      // Spread over the last half hour so the class list reads like a class.
      submittedAt: new Date(Date.now() - Math.floor(Math.random() * 30 * 60 * 1000)),
    },
    select: { id: true },
  });
  return { submissionId: submission.id };
}

async function loadAutoSubmissions(classAssignmentId: string) {
  const documents = await prisma.document.findMany({
    where: {
      classAssignmentId,
      deletedAt: null,
      archivedAt: null,
      membership: { user: { email: { in: AUTO_EMAILS } } },
    },
    select: {
      membership: { select: { user: { select: { email: true } } } },
      submissions: {
        orderBy: { submittedAt: 'desc' },
        take: 1,
        select: { id: true, gradedAt: true, releasedAt: true },
      },
    },
  });
  return documents.flatMap((document) => {
    const submission = document.submissions[0];
    if (!submission) return [];
    return [{ email: document.membership?.user?.email ?? '', ...submission }];
  });
}

/**
 * Leaves two auto submissions in Needs Grading (the planned pair when they are
 * still ungraded) and grades and releases the rest with the real Grading
 * Assistant. Graded work that was never released is released. Only the auto
 * students' work is read; the editable students are never touched.
 */
async function settleDemoClassGrading(params: {
  context: FillContext;
  states: Map<string, DemoClassStudentState>;
  deps: DemoClassDeps;
}) {
  const { context, states, deps } = params;
  const submissions = await loadAutoSubmissions(context.id);
  for (const submission of submissions) {
    if (submission.gradedAt && !submission.releasedAt) {
      await prisma.submission.update({
        where: { id: submission.id },
        data: { releasedAt: submission.gradedAt },
      });
    }
  }
  const ungraded = submissions
    .filter((submission) => !submission.gradedAt)
    .sort(
      (a, b) =>
        Number(states.get(b.email) === 'submitted') -
        Number(states.get(a.email) === 'submitted')
    );
  const toGrade = ungraded.slice(DEMO_CLASS_NEEDS_GRADING_COUNT);
  const teacher = context.class.teachers[0];
  if (!teacher || toGrade.length === 0) return 0;

  let graded = 0;
  for (const [position, entry] of toGrade.entries()) {
    if (position > 0) await deps.sleep(GRADE_SPACING_MS);
    try {
      const ok = await deps.grade({
        teacherUserId: teacher.userId,
        teacherMembershipId: teacher.id,
        submissionId: entry.id,
      });
      if (!ok) {
        deps.log(`grading assistant declined ${entry.id}`);
        continue;
      }
      graded += 1;
      const submission = await prisma.submission.findUnique({
        where: { id: entry.id },
        select: { gradedAt: true },
      });
      if (submission?.gradedAt) {
        await prisma.submission.update({
          where: { id: entry.id },
          data: { releasedAt: submission.gradedAt },
        });
      }
    } catch (error) {
      deps.log(`could not grade ${entry.id}`, error);
    }
  }
  return graded;
}

/**
 * Writes work for every auto student who has none yet on one class
 * assignment, then grades and releases all but two of the auto submissions
 * with the real Grading Assistant. Safe to call twice: students with work are skipped.
 */
export async function fillDemoClassAssignment(
  params: { classAssignmentId: string; mode: DemoClassFillMode },
  deps: DemoClassDeps = demoClassDefaultDeps
) {
  if (!deps.enabled()) return { written: 0, graded: 0 };
  if (inFlight.has(params.classAssignmentId)) return { written: 0, graded: 0 };
  inFlight.add(params.classAssignmentId);
  try {
    const context = await loadFillContext(params.classAssignmentId);
    if (!context || context.class.students.length === 0) {
      return { written: 0, graded: 0 };
    }
    const states = planDemoClassStates({
      mode: params.mode,
      seedKey: context.id,
    });

    let written = 0;
    await mapWithConcurrency(context.class.students, WRITER_CONCURRENCY, async (membership) => {
      const email = membership.user?.email ?? '';
      const state = states.get(email);
      if (!state) return;
      try {
        const result = await writeOneStudent({
          context,
          membershipId: membership.id,
          email,
          state,
          deps,
        });
        if (result) written += 1;
      } catch (error) {
        deps.log(`could not write for ${email}`, error);
      }
    });

    const graded = await settleDemoClassGrading({ context, states, deps });
    return { written, graded };
  } finally {
    inFlight.delete(params.classAssignmentId);
  }
}

/** Hook for `createAssignmentDeployedToClasses`: fills in the background. */
export async function applyDemoClassForNewClassAssignments(
  params: { classIds: string[]; assignmentId: string },
  deps: DemoClassDeps = demoClassDefaultDeps
) {
  if (!deps.enabled()) return [];
  const classAssignments = await prisma.classAssignment.findMany({
    where: {
      assignmentId: params.assignmentId,
      classId: { in: [...new Set(params.classIds)] },
      class: { students: { some: { user: { email: { in: AUTO_EMAILS } } } } },
    },
    select: { id: true },
  });
  // Returned only so tests can wait; the deploy path never awaits these.
  return classAssignments.map((classAssignment) =>
    fillDemoClassAssignment(
      { classAssignmentId: classAssignment.id, mode: 'live' },
      deps
    ).catch((error) => {
      deps.log('live fill failed', error);
      return { written: 0, graded: 0 };
    })
  );
}

function exitTicketFields(starter: DemoClassStarterAssignment) {
  const form = new FormData();
  form.set('exitTicketPromptVersion', '3');
  form.set('exitTicketKind', 'reflection');
  form.set('exitTicketPromptText', starter.prompt);
  form.set('submitForGrade', 'true');
  const parsed = parseAssignmentExitTicket(form);
  if (!parsed.success) return null;
  return {
    prompt: parsed.value.prompt,
    exitTicketConfigJson:
      parsed.value.exitTicketConfigJson as unknown as Prisma.InputJsonValue,
  };
}

async function loadDemoTeacherClass(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!isDemoClassTeacherEmail(user?.email)) return null;
  const membership = await prisma.orgMembership.findFirst({
    where: { userId, isActive: true, role: 'TEACHER' },
    select: {
      id: true,
      organizationId: true,
      classesAsTeacher: {
        where: { code: DEMO_CLASS.code, isArchived: false },
        select: {
          id: true,
          schoolId: true,
          _count: { select: { classAssignments: true } },
        },
        take: 1,
      },
    },
  });
  const klass = membership?.classesAsTeacher[0];
  if (!membership || !klass) return null;
  return { membership, klass };
}

async function createStarterAssignments(params: {
  classId: string;
  schoolId: string;
  organizationId: string;
  teacherMembershipId: string;
}) {
  const created: string[] = [];
  const startedAt = Date.now();
  for (const [position, starter] of DEMO_CLASS_STARTER_ASSIGNMENTS.entries()) {
    const type = await prisma.assignmentType.findFirst({
      where: { kind: starter.kind, archivedAt: null },
      select: { id: true, kind: true, rubric: { select: { name: true } } },
    });
    if (!type) continue;
    const available = await isAssignmentTypeAvailableForEveryScope({
      assignmentTypeId: type.id,
      scopes: [
        {
          organizationId: params.organizationId,
          schoolId: params.schoolId,
          teacherProfileId: params.teacherMembershipId,
        },
      ],
    });
    if (!available) continue;
    const exitTicket = starter.kind === 'exit_ticket' ? exitTicketFields(starter) : null;
    if (starter.kind === 'exit_ticket' && !exitTicket) continue;
    // Oldest first, a day apart, so the class reads like a few weeks of work.
    const createdAt = new Date(
      startedAt - (DEMO_CLASS_STARTER_ASSIGNMENTS.length - position) * 24 * 60 * 60 * 1000
    );
    const assignment = await prisma.assignment.create({
      data: {
        assignmentTypeId: type.id,
        title: starter.title,
        prompt: exitTicket?.prompt ?? starter.prompt,
        ...(exitTicket ? { exitTicketConfigJson: exitTicket.exitTicketConfigJson } : {}),
        submitForGrade: true,
        pointValue: defaultPointValueForNewAssignment({
          kind: type.kind,
          rubricName: type.rubric?.name ?? null,
        }),
        gradingAssistantStrictnessLevel: DEFAULT_GRADING_ASSISTANT_STRICTNESS_LEVEL,
        ...SOLO_COLLABORATION_SETTINGS,
        createdAt,
        classAssignments: {
          create: { classId: params.classId, createdAt },
        },
      },
      select: { classAssignments: { select: { id: true } } },
    });
    const classAssignmentId = assignment.classAssignments[0]?.id;
    if (classAssignmentId) created.push(classAssignmentId);
  }
  return created;
}

/**
 * Called when Brian Teacher opens the dashboard. An empty class gets the
 * opening set; otherwise any assignment where an auto student is missing work,
 * left a draft, or where more than two auto submissions wait for grading is
 * filled and graded again, one assignment at a time. That also recovers a fill
 * a restart interrupted. Resolves when that work is done, so callers that must
 * not wait (the dashboard loader) never await it; tests do.
 */
export async function ensureDemoClass(
  params: { userId: string },
  deps: DemoClassDeps = demoClassDefaultDeps
) {
  if (!deps.enabled()) return;
  const found = await loadDemoTeacherClass(params.userId);
  if (!found) return;
  const { membership, klass } = found;

  if (klass._count.classAssignments === 0) {
    if (starterSetRunning) return;
    starterSetRunning = true;
    return (async () => {
      try {
        const classAssignmentIds = await createStarterAssignments({
          classId: klass.id,
          schoolId: klass.schoolId,
          organizationId: membership.organizationId,
          teacherMembershipId: membership.id,
        });
        for (const classAssignmentId of classAssignmentIds) {
          await fillDemoClassAssignment({ classAssignmentId, mode: 'starter' }, deps);
        }
      } catch (error) {
        deps.log('starter set failed', error);
      } finally {
        starterSetRunning = false;
      }
    })();
  }

  if (starterSetRunning || repairRunning) return;
  const classAssignments = await prisma.classAssignment.findMany({
    where: {
      classId: klass.id,
      class: {
        students: {
          some: {
            user: { email: { in: AUTO_EMAILS } },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      documents: {
        where: { deletedAt: null, archivedAt: null, membership: { user: { email: { in: AUTO_EMAILS } } } },
        select: {
          id: true,
          text: true,
          createdAt: true,
          submissions: {
            orderBy: { submittedAt: 'desc' },
            take: 1,
            select: { id: true, gradedAt: true, releasedAt: true },
          },
        },
      },
    },
  });
  const now = Date.now();
  const needsWork = classAssignments.filter((classAssignment) => {
    const documents = classAssignment.documents;
    const live = documents.filter(
      (document) =>
        document.text?.trim() ||
        document.submissions.length > 0 ||
        now - document.createdAt.getTime() <= STALE_PLACEHOLDER_MS
    );
    if (live.length < AUTO_EMAILS.length) return true;
    // A draft that was never submitted.
    if (documents.some((document) => document.text?.trim() && document.submissions.length === 0)) {
      return true;
    }
    const latest = documents.flatMap((document) => document.submissions.slice(0, 1));
    if (latest.some((submission) => submission.gradedAt && !submission.releasedAt)) return true;
    return (
      latest.filter((submission) => !submission.gradedAt).length > DEMO_CLASS_NEEDS_GRADING_COUNT
    );
  });
  if (needsWork.length === 0) return;
  // One at a time: grading is limited per teacher, so parallel repairs would
  // only queue behind each other's rate limit.
  repairRunning = true;
  return (async () => {
    try {
      for (const classAssignment of needsWork) {
        await fillDemoClassAssignment(
          { classAssignmentId: classAssignment.id, mode: 'live' },
          deps
        ).catch((error) => deps.log('repair fill failed', error));
      }
    } finally {
      repairRunning = false;
    }
  })();
}
