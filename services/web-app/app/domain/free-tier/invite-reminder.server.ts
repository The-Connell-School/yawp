import { prisma } from '~/utils/db.server';
import { FREE_TIER_INVITE_REMINDERS_FLAG } from '~/domain/feature-flags/feature-flags';
import {
  isFeatureFlagEnabled,
  resolvedFreeTierRollout,
} from '~/domain/feature-flags/feature-flags.server';
import { BELOW_HS_TAG } from './grade-gate';
import { INVITE_REMINDER_EMAIL_KIND, sendFreeTierReleaseEmail } from './email.server';
import {
  INVITE_REMINDER_AUTO_WINDOW_MS,
  inviteReminderDueAt,
  type InviteReminderHistory,
} from './invite-reminder';

/** Bounded work per scheduled run; the next minute picks up the rest. */
const AUTO_BATCH = 25;

export interface DueInviteReminder {
  applicationId: string;
  email: string;
  name: string;
  schoolName: string;
  releasedAt: Date;
  /** 1 for the first reminder, 2 for the second. */
  reminderNumber: number;
  dueAt: Date;
}

type ReminderLog = { createdAt: Date; success: boolean };

export function inviteReminderHistory(releasedAt: Date, logs: ReminderLog[]): InviteReminderHistory {
  const ordered = [...logs].sort((a, b) => +a.createdAt - +b.createdAt);
  const successes = ordered.filter((log) => log.success);
  const lastSentAt = successes.at(-1)?.createdAt ?? null;
  return {
    releasedAt,
    sent: successes.length,
    lastSentAt,
    lastAttemptAt: ordered.at(-1)?.createdAt ?? null,
    failuresSinceSent: ordered.filter((log) => !log.success && (!lastSentAt || log.createdAt > lastSentAt)).length,
  };
}

const reminderLogs = {
  where: { kind: INVITE_REMINDER_EMAIL_KIND },
  select: { createdAt: true, success: true },
} as const;

/** Released teachers with no account whose next reminder is due now. */
export async function listDueInviteReminders(
  now: Date,
  options: { allAges: boolean; take?: number }
): Promise<DueInviteReminder[]> {
  const rows: DueInviteReminder[] = [];
  let cursor: string | undefined;
  while (true) {
    const apps = await prisma.freeTierApplication.findMany({
      where: {
        status: 'INVITED',
        userId: null,
        releasedAt: options.allAges
          ? { not: null }
          : { gte: new Date(+now - INVITE_REMINDER_AUTO_WINDOW_MS) },
        NOT: { tags: { has: BELOW_HS_TAG } },
      },
      orderBy: { id: 'asc' },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        email: true,
        name: true,
        schoolName: true,
        releasedAt: true,
        emailLogs: reminderLogs,
      },
    });
    for (const app of apps) {
      const history = inviteReminderHistory(app.releasedAt!, app.emailLogs);
      const dueAt = inviteReminderDueAt(history);
      if (!dueAt || dueAt > now) continue;
      rows.push({
        applicationId: app.id,
        email: app.email,
        name: app.name,
        schoolName: app.schoolName,
        releasedAt: app.releasedAt!,
        reminderNumber: history.sent + 1,
        dueAt,
      });
      if (options.take && rows.length >= options.take) return rows;
    }
    if (apps.length < 100) break;
    cursor = apps.at(-1)!.id;
  }
  return rows.sort((a, b) => +a.releasedAt - +b.releasedAt);
}

export type InviteReminderOutcome = 'sent' | 'failed' | 'skipped';

/**
 * Send one due reminder. A per-application advisory lock and a recheck inside
 * it keep two app instances (or the job and the backfill) from double-sending,
 * and skip anyone who created an account in the meantime.
 */
export async function sendDueInviteReminder(
  applicationId: string,
  now: Date,
  options: { allAges: boolean }
): Promise<InviteReminderOutcome> {
  return prisma.$transaction(
    async (tx) => {
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtext(${`free_tier_invite_reminder:${applicationId}`})) AS locked`;
      if (!lock?.locked) return 'skipped' as const;
      const app = await tx.freeTierApplication.findUnique({
        where: { id: applicationId },
        select: {
          id: true,
          status: true,
          userId: true,
          email: true,
          name: true,
          schoolName: true,
          releasedAt: true,
          tags: true,
          emailLogs: reminderLogs,
        },
      });
      if (!app || app.status !== 'INVITED' || app.userId || !app.releasedAt) return 'skipped' as const;
      if (app.tags.includes(BELOW_HS_TAG)) return 'skipped' as const;
      if (!options.allAges && +app.releasedAt < +now - INVITE_REMINDER_AUTO_WINDOW_MS) return 'skipped' as const;
      const dueAt = inviteReminderDueAt(inviteReminderHistory(app.releasedAt, app.emailLogs));
      if (!dueAt || dueAt > now) return 'skipped' as const;
      const sent = await sendFreeTierReleaseEmail({
        applicationId: app.id,
        email: app.email,
        name: app.name,
        schoolName: app.schoolName,
        reminder: true,
      });
      return sent.ok ? ('sent' as const) : ('failed' as const);
    },
    { maxWait: 10_000, timeout: 60_000 }
  );
}

/** Scheduled step: no-op unless free tier is on and the reminders flag is on. */
export async function runInviteReminders(now = new Date()) {
  const rollout = await resolvedFreeTierRollout(prisma);
  if (rollout.mode === 'off') return { sent: 0, failed: 0 };
  if (!(await isFeatureFlagEnabled(FREE_TIER_INVITE_REMINDERS_FLAG, null))) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  const due = await listDueInviteReminders(now, { allAges: false, take: AUTO_BATCH });
  for (const row of due) {
    const outcome = await sendDueInviteReminder(row.applicationId, now, { allAges: false });
    if (outcome === 'sent') sent += 1;
    if (outcome === 'failed') failed += 1;
  }
  return { sent, failed };
}

/**
 * One-time backfill for teachers already stuck in INVITED, of any age. Dry run
 * by default: lists who would get a reminder and writes nothing.
 */
export async function backfillInviteReminders(options: { apply: boolean; now?: Date }) {
  const now = options.now ?? new Date();
  const rows = await listDueInviteReminders(now, { allAges: true });
  if (!options.apply) return { mode: 'dry-run' as const, rows, results: [] };
  const results: { applicationId: string; email: string; outcome: InviteReminderOutcome }[] = [];
  for (const row of rows) {
    results.push({
      applicationId: row.applicationId,
      email: row.email,
      outcome: await sendDueInviteReminder(row.applicationId, now, { allAges: true }),
    });
  }
  return { mode: 'apply' as const, rows, results };
}
