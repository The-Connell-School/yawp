/**
 * Invite reminders: released teachers (INVITED) who never created an account
 * get up to two emails, each with a fresh join link. Pure timing rules here;
 * delivery lives in invite-reminder.server.ts.
 */
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const INVITE_REMINDER_FIRST_AFTER_MS = 3 * DAY;
export const INVITE_REMINDER_SECOND_AFTER_MS = 10 * DAY;
/** A backfilled first reminder still gets a gap before the second. */
export const INVITE_REMINDER_MIN_GAP_MS = 5 * DAY;
export const INVITE_REMINDER_MAX = 2;
export const INVITE_REMINDER_RETRY_AFTER_MS = HOUR;
export const INVITE_REMINDER_MAX_FAILURES = 3;
/**
 * The automatic job only covers teachers released this recently (the life of
 * the original join link). Older ones go through the dry-run-first backfill.
 */
export const INVITE_REMINDER_AUTO_WINDOW_MS = 30 * DAY;

export interface InviteReminderHistory {
  releasedAt: Date;
  /** Successful reminders so far. */
  sent: number;
  lastSentAt: Date | null;
  /** Latest attempt, successful or not. */
  lastAttemptAt: Date | null;
  /** Failed attempts since the last successful reminder. */
  failuresSinceSent: number;
}

/** When the next reminder may go out, or null when no more will. */
export function inviteReminderDueAt(h: InviteReminderHistory): Date | null {
  if (h.sent >= INVITE_REMINDER_MAX) return null;
  if (h.failuresSinceSent >= INVITE_REMINDER_MAX_FAILURES) return null;
  const candidates = [
    +h.releasedAt + (h.sent === 0 ? INVITE_REMINDER_FIRST_AFTER_MS : INVITE_REMINDER_SECOND_AFTER_MS),
  ];
  if (h.sent > 0 && h.lastSentAt) candidates.push(+h.lastSentAt + INVITE_REMINDER_MIN_GAP_MS);
  if (h.failuresSinceSent > 0 && h.lastAttemptAt)
    candidates.push(+h.lastAttemptAt + INVITE_REMINDER_RETRY_AFTER_MS);
  return new Date(Math.max(...candidates));
}

export function parseInviteReminderArgs(argv: string[]) {
  const known = new Set(['--apply', '--dry-run']);
  const unknown = argv.filter((arg) => !known.has(arg));
  if (unknown.length) throw new Error(`Unknown argument ${unknown[0]}. Use --dry-run or --apply.`);
  if (argv.includes('--apply') && argv.includes('--dry-run'))
    throw new Error('Pass either --dry-run or --apply.');
  return { apply: argv.includes('--apply') };
}
