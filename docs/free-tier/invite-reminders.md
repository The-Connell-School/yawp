# Free-tier invite reminders

Teachers who are let off the waitlist get one "You're in: start your Yawp! classroom" email. Until now, if they never created an account, nothing else went out, and they stayed `INVITED` (holding a slot) indefinitely.

## What sends

Flag `free-tier-invite-reminders` (default off everywhere). When it is set to **Everyone** and free tier is on, the approval-delivery job (`POST /api/jobs/approval-delivery`, every minute) also runs `runInviteReminders`:

| Reminder | When | Email |
| --- | --- | --- |
| 1 | 3 days after release | Same body as the release email, fresh 30-day join link, subject "Reminder: your free Yawp! classroom is waiting" |
| 2 | 10 days after release (and at least 5 days after reminder 1) | Same |

Rules:

- Only `INVITED` applications with no `userId`. Creating an account moves the teacher to `ACCOUNT_CREATED`, which stops reminders.
- Grade-gate declines (`below-hs` tag) are never reminded.
- The job only covers teachers released in the last 30 days. Older ones are left to the backfill below, so turning the flag on never mails a long-stuck list by surprise.
- Each send is logged as `FreeTierEmailLog.kind = 'invite_reminder'`. A failed send is retried after an hour, and stops after 3 failures in a row.
- A per-application advisory lock keeps two app instances, or the job and the backfill, from double-sending.
- At most 25 reminders per job run.

## Backfill for teachers already stuck

Dry run first (writes and sends nothing, lists every teacher who would get a reminder now, of any age):

```
cd services/web-app
DATABASE_URL=... bun run scripts/backfill-free-tier-invite-reminders.ts            # dry run
DATABASE_URL=... bun run scripts/backfill-free-tier-invite-reminders.ts --apply    # sends
```

Send Brian the dry-run list before running `--apply`. The backfill needs the same email and link env as the app (`FREE_TIER_LINK_HMAC_SECRET`, `PRIMARY_APP_URL`, email provider settings). Running it twice sends nothing new: a teacher's second reminder only becomes due 5 days after the first.

## Rollout

1. Merge and deploy (flag off: nothing changes).
2. Run the backfill dry run; Brian reviews the list; run `--apply`.
3. Turn `free-tier-invite-reminders` to Everyone at `/app/admin/access-flags` (Internal's flags page only lists it after Internal restarts).
