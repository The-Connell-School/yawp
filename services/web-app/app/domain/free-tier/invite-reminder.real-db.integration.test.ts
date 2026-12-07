import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';
const send = mock(
  async (_: any): Promise<any> => ({ status: 'success', data: { id: 'captured' } })
);
mock.module('~/utils/email.server', () => ({ sendEmail: send }));

const DAY = 24 * 60 * 60 * 1000;
const enabled = process.env.APPROVAL_V2_DB_TESTS === '1';
describe.skipIf(!enabled)('free-tier invite reminders', () => {
  let db: typeof import('~/utils/db.server').prisma;
  let api: typeof import('./invite-reminder.server');
  const ids: string[] = [];
  const now = new Date('2026-12-07T15:00:00Z');
  const daysAgo = (days: number) => new Date(+now - days * DAY);
  const later = (days: number) => new Date(+now + days * DAY);

  async function setFlag(name: string, mode: string) {
    const value = JSON.stringify({ mode, orgIds: [] });
    await db.setting.upsert({ where: { name }, create: { name, value }, update: { value } });
  }
  async function invited(releasedDaysAgo: number, more: Record<string, unknown> = {}) {
    const app = await db.freeTierApplication.create({
      data: {
        name: 'Ms. Okafor',
        email: `invite-${crypto.randomUUID()}@example.org`,
        schoolName: 'Lincoln High',
        location: 'Local',
        gradeLevel: '11',
        status: 'INVITED',
        releasedAt: daysAgo(releasedDaysAgo),
        ...more,
      },
    });
    ids.push(app.id);
    return app;
  }
  const reminders = (applicationId: string) =>
    db.freeTierEmailLog.findMany({
      where: { applicationId, kind: 'invite_reminder' },
      orderBy: { createdAt: 'asc' },
    });
  const sentTo = (email: string) => send.mock.calls.filter(([message]) => message.to === email);

  beforeEach(async () => {
    db = (await import('~/utils/db.server')).prisma;
    api = await import('./invite-reminder.server');
    await db.freeTierApplication.deleteMany({ where: { id: { in: ids } } });
    ids.length = 0;
    process.env.FREE_TIER_LINK_HMAC_SECRET = 'local-invite-reminder-test-secret';
    process.env.PRIMARY_APP_URL = 'http://localhost:5199';
    send.mockClear();
    send.mockImplementation(async () => ({ status: 'success', data: { id: 'captured' } }));
    await setFlag('feature_flag.free_tier', 'everyone');
    await setFlag('feature_flag.free-tier-invite-reminders', 'everyone');
  });
  afterAll(async () => {
    if (!db) return;
    await db.freeTierApplication.deleteMany({ where: { id: { in: ids } } });
    await setFlag('feature_flag.free-tier-invite-reminders', 'off');
    await db.$disconnect();
  });

  test('sends a fresh link on day 3 and day 10, then stops', async () => {
    const app = await invited(4);
    await api.runInviteReminders(now);
    const first = sentTo(app.email);
    expect(first).toHaveLength(1);
    expect(first[0]![0].subject).toBe('Reminder: your free Yawp! classroom is waiting');
    expect(first[0]![0].text).toContain('/free/join?t=');
    expect(await reminders(app.id)).toHaveLength(1);

    await api.runInviteReminders(now);
    expect(sentTo(app.email)).toHaveLength(1);

    // Day 10 after release, and at least 5 days after the first.
    await db.freeTierEmailLog.updateMany({ where: { applicationId: app.id }, data: { createdAt: daysAgo(1) } });
    await api.runInviteReminders(later(5));
    expect(sentTo(app.email)).toHaveLength(1);
    await api.runInviteReminders(later(6));
    expect(sentTo(app.email)).toHaveLength(2);
    await api.runInviteReminders(later(20));
    expect(sentTo(app.email)).toHaveLength(2);
  });

  test('nothing before day 3, nothing once they create an account', async () => {
    const early = await invited(2);
    const joined = await invited(5, { status: 'ACCOUNT_CREATED', userId: `user-${crypto.randomUUID()}` });
    await api.runInviteReminders(now);
    expect(sentTo(early.email)).toHaveLength(0);
    expect(sentTo(joined.email)).toHaveLength(0);
  });

  test('flag off sends nothing', async () => {
    const app = await invited(4);
    await setFlag('feature_flag.free-tier-invite-reminders', 'off');
    await api.runInviteReminders(now);
    expect(sentTo(app.email)).toHaveLength(0);
  });

  test('grade-gate declines are never reminded', async () => {
    const app = await invited(4, { tags: ['below-hs'] });
    await api.runInviteReminders(now);
    expect(sentTo(app.email)).toHaveLength(0);
  });

  test('a failed send is retried after an hour, not every minute', async () => {
    const app = await invited(4);
    send.mockImplementation(async () => ({ status: 'error', error: 'boom' }));
    await api.runInviteReminders(now);
    // Logs carry the real clock; pin the failed attempt to the test clock.
    await db.freeTierEmailLog.updateMany({ where: { applicationId: app.id }, data: { createdAt: now } });
    await api.runInviteReminders(new Date(+now + 10 * 60 * 1000));
    expect(sentTo(app.email)).toHaveLength(1);
    send.mockImplementation(async () => ({ status: 'success', data: { id: 'captured' } }));
    await api.runInviteReminders(new Date(+now + 61 * 60 * 1000));
    expect(sentTo(app.email)).toHaveLength(2);
    expect((await reminders(app.id)).map((log) => log.success)).toEqual([false, true]);
  });

  test('older stuck teachers wait for the backfill, which is a dry run by default', async () => {
    const old = await invited(60);
    await api.runInviteReminders(now);
    expect(sentTo(old.email)).toHaveLength(0);

    const dry = await api.backfillInviteReminders({ apply: false, now });
    expect(dry.mode).toBe('dry-run');
    expect(dry.rows.find((row) => row.applicationId === old.id)?.reminderNumber).toBe(1);
    expect(sentTo(old.email)).toHaveLength(0);
    expect(await reminders(old.id)).toHaveLength(0);

    const applied = await api.backfillInviteReminders({ apply: true, now });
    expect(applied.results.find((row) => row.applicationId === old.id)?.outcome).toBe('sent');
    expect(sentTo(old.email)).toHaveLength(1);
    const again = await api.backfillInviteReminders({ apply: true, now });
    expect(again.rows.find((row) => row.applicationId === old.id)).toBeUndefined();
    expect(sentTo(old.email)).toHaveLength(1);
  });
});
