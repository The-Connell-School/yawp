import { parseInviteReminderArgs } from '~/domain/free-tier/invite-reminder';
import { backfillInviteReminders } from '~/domain/free-tier/invite-reminder.server';

function databaseTarget() {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return 'DATABASE_URL is not set';
  try {
    const url = new URL(raw);
    return `${url.hostname}:${url.port || '5432'}${url.pathname}`;
  } catch {
    return 'DATABASE_URL is set';
  }
}

const day = (value: Date) => value.toISOString().slice(0, 10);
const { apply } = parseInviteReminderArgs(process.argv.slice(2));
const result = await backfillInviteReminders({ apply });
console.log(
  `Free-tier invite reminders (${result.mode})\ndatabase: ${databaseTarget()}\n${result.rows.length} teacher(s) released with no account and a reminder due`
);
for (const row of result.rows) {
  console.log(
    `- ${row.applicationId} ${row.email} ${row.schoolName}: released ${day(row.releasedAt)}, reminder ${row.reminderNumber} of 2`
  );
}
if (result.mode === 'dry-run') {
  console.log('Nothing was sent. Re-run with --apply to email each teacher above a fresh join link.');
} else {
  for (const row of result.results) console.log(`- ${row.applicationId} ${row.email}: ${row.outcome}`);
}
