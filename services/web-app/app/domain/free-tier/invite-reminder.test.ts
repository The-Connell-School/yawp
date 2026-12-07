import { expect, test } from 'bun:test';
import { inviteReminderDueAt, parseInviteReminderArgs } from './invite-reminder';

const DAY = 24 * 60 * 60 * 1000;
const released = new Date('2026-12-01T15:00:00Z');
const at = (days: number) => new Date(+released + days * DAY);
const none = { sent: 0, lastSentAt: null, lastAttemptAt: null, failuresSinceSent: 0 };

test('first reminder is due 3 days after release', () => {
  expect(inviteReminderDueAt({ releasedAt: released, ...none })).toEqual(at(3));
});

test('second reminder is due 10 days after release', () => {
  expect(inviteReminderDueAt({ releasedAt: released, ...none, sent: 1, lastSentAt: at(3), lastAttemptAt: at(3) })).toEqual(at(10));
});

test('second reminder waits at least 5 days after the first (late backfill)', () => {
  expect(inviteReminderDueAt({ releasedAt: released, ...none, sent: 1, lastSentAt: at(40), lastAttemptAt: at(40) })).toEqual(at(45));
});

test('no reminder after two have gone out', () => {
  expect(inviteReminderDueAt({ releasedAt: released, ...none, sent: 2, lastSentAt: at(10), lastAttemptAt: at(10) })).toBeNull();
});

test('a failed send waits an hour, and three failures in a row stop it', () => {
  expect(inviteReminderDueAt({ releasedAt: released, ...none, lastAttemptAt: at(3), failuresSinceSent: 1 })).toEqual(
    new Date(+at(3) + 60 * 60 * 1000)
  );
  expect(inviteReminderDueAt({ releasedAt: released, ...none, lastAttemptAt: at(3), failuresSinceSent: 3 })).toBeNull();
});

test('backfill defaults to a dry run and accepts one mode flag', () => {
  expect(parseInviteReminderArgs([])).toEqual({ apply: false });
  expect(parseInviteReminderArgs(['--dry-run'])).toEqual({ apply: false });
  expect(parseInviteReminderArgs(['--apply'])).toEqual({ apply: true });
  expect(() => parseInviteReminderArgs(['--apply', '--dry-run'])).toThrow('Pass either --dry-run or --apply.');
  expect(() => parseInviteReminderArgs(['--prod'])).toThrow('Unknown argument --prod');
});
