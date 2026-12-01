import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import { readFileSync } from 'node:fs';
const send = mock(
  async (_: any): Promise<any> => ({
    status: 'success',
    data: { id: 'captured' },
  })
);
mock.module('~/utils/email.server', () => ({ sendEmail: send }));
mock.module('./approval-hooks.server', () => ({
  ensureFreeTierProductionApprovalHooks: async () => {},
  getApprovalHooks: () => ({
    onApplicationApproved: async () => {},
    onApplicationRejected: async () => {},
  }),
}));
const enabled = process.env.APPROVAL_V2_DB_TESTS === '1';
describe.skipIf(!enabled)('approval v2 durable lifecycle', () => {
  let db: typeof import('~/utils/db.server').prisma;
  let api: typeof import('./approval-v2.server');
  const ids: string[] = [];
  const organizationId = `approval-suite-${crypto.randomUUID()}`;
  const now = new Date('2026-10-14T15:02:00Z');
  async function flag(mode = 'targeted', orgIds = [organizationId]) {
    await db.setting.upsert({
      where: { name: 'feature_flag.free_tier' },
      create: {
        name: 'feature_flag.free_tier',
        value: JSON.stringify({ mode, orgIds }),
      },
      update: { value: JSON.stringify({ mode, orgIds }) },
    });
  }
  async function fixture() {
    const app = await db.freeTierApplication.create({
      data: {
        name: 'Ms. Okafor',
        email: `approval-${crypto.randomUUID()}@example.org`,
        schoolName: 'Lincoln High',
        location: 'Local',
        gradeLevel: '11',
        userId: 'approval-test-user',
        organizationId,
        status: 'SENT',
      },
    });
    ids.push(app.id);
    const approval = await db.freeTierAdminApproval.create({
      data: {
        applicationId: app.id,
        createdAt: new Date(+now - 1000),
        adminName: 'Dr. Patel',
        adminEmail: 'patel+approval@example.org',
        emailCopyVersionHash: 'test',
        firstSentAt: now,
        nextAutoReminderAt: new Date(+now + api.WEEK_MS),
        nextTeacherFollowUpAt: new Date(+now + api.WEEK_MS),
      },
    });
    return { app, approval };
  }
  beforeEach(async () => {
    db = (await import('~/utils/db.server')).prisma;
    api = await import('./approval-v2.server');
    await db.freeTierApplication.deleteMany({ where: { id: { in: ids } } });
    ids.length = 0;
    process.env.FREE_TIER_LINK_HMAC_SECRET = 'local-approval-v2-test-secret';
    process.env.PRIMARY_APP_URL = 'http://localhost:5199';
    send.mockClear();
    send.mockImplementation(async () => ({
      status: 'success',
      data: { id: 'captured' },
    }));
    await flag();
  });
  afterAll(async () => {
    if (db) {
      await db.freeTierApplication.deleteMany({ where: { id: { in: ids } } });
      await flag('off');
      await db.$disconnect();
    }
    mock.restore();
  });
  test('before and at seven days, repeated/concurrent runs, three shared resends, teacher follow-up stop policy', async () => {
    const { app, approval } = await fixture();
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS - 1));
    expect(send).toHaveBeenCalledTimes(0);
    for (let week = 1; week <= 5; week++) {
      const clock = new Date(+now + week * api.WEEK_MS);
      await Promise.all([
        api.runApprovalJobs(clock),
        api.runApprovalJobs(clock),
      ]);
      await api.runApprovalJobs(clock);
    }
    const row = await db.freeTierAdminApproval.findUniqueOrThrow({
      where: { id: approval.id },
    });
    expect(row.reminderCount).toBe(3);
    expect(row.nextAutoReminderAt).toBeNull();
    expect(row.teacherFollowUpCount).toBe(5);
    expect(row.stopReason).toBe('max_reached');
    expect(row.needsManualFollowUp).toBe(true);
    expect(send).toHaveBeenCalledTimes(8);
    await db.freeTierApplication.update({
      where: { id: app.id },
      data: { status: 'APPROVED' },
    });
    await api.runApprovalJobs(new Date(+now + 6 * api.WEEK_MS));
    expect(send).toHaveBeenCalledTimes(8);
  });
  test('existing three-reminder records stop without sending a fourth reminder', async () => {
    const { approval } = await fixture();
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: { reminderCount: 3 },
    });
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    const row = await db.freeTierAdminApproval.findUniqueOrThrow({
      where: { id: approval.id },
    });
    expect(row).toMatchObject({
      reminderCount: 3,
      autoRemindersStopped: true,
      nextAutoReminderAt: null,
      stopReason: 'max_reached',
    });
    expect(
      await db.freeTierApprovalDelivery.count({
        where: { approvalId: approval.id, kind: 'admin_reminder' },
      })
    ).toBe(0);
    expect(send).toHaveBeenCalledTimes(1); // Teacher follow-up only.
  });
  test('manual resends count and do not move weekly cadence; ten minute cooldown', async () => {
    const { app, approval } = await fixture();
    const clock = new Date(+now + 1000);
    const result = await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'manual-1',
      now: clock,
    });
    expect(result.ok).toBe(true);
    await api.runApprovalJobs(clock);
    const row = await db.freeTierAdminApproval.findUniqueOrThrow({
      where: { id: approval.id },
    });
    expect(row.reminderCount).toBe(1);
    expect(row.lastReminderSource).toBe('manual');
    expect(row.nextAutoReminderAt?.getTime()).toBe(+now + api.WEEK_MS);
    expect(
      (
        await api.queueManualApprovalReminder({
          applicationId: app.id,
          idempotencyKey: 'manual-2',
          now: clock,
        })
      ).ok
    ).toBe(false);
  });
  test('forward validates owner and fields, supersedes old links and persists chain plus notification', async () => {
    const { app, approval } = await fixture();
    const { mintSignedLink, peekSignedLink } =
      await import('./signed-link.server');
    const old = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_APPROVE',
    });
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: { signedLinkId: old.linkId },
    });
    const input = {
      applicationId: app.id,
      userId: 'approval-test-user',
      currentApprovalId: approval.id,
      newAdminName: 'Ms. Rivera',
      newAdminEmail: 'rivera@example.org',
      request: new Request('http://localhost/test'),
    };
    expect(
      (await api.forwardApprovalRequest({ ...input, userId: 'someone-else' }))
        .ok
    ).toBe(false);
    expect(
      (
        await api.forwardApprovalRequest({
          ...input,
          newAdminName: ' ',
          newAdminEmail: 'bad',
        })
      ).ok
    ).toBe(false);
    expect((await api.forwardApprovalRequest(input)).ok).toBe(true);
    expect((await api.forwardApprovalRequest(input)).ok).toBe(false);
    expect(
      (
        await peekSignedLink({
          token: old.token,
          expectedPurpose: 'ADMIN_APPROVE',
        })
      ).ok
    ).toBe(false);
    const next = await db.freeTierAdminApproval.findFirstOrThrow({
      where: { applicationId: app.id, status: 'PENDING' },
    });
    expect(next.redirectedFromId).toBe(approval.id);
    expect(next.forwardedByRole).toBe('teacher');
    expect(
      await db.freeTierApprovalDelivery.count({
        where: { approvalId: next.id, state: 'QUEUED' },
      })
    ).toBe(2);
    await api.runApprovalJobs(new Date());
    expect(send).toHaveBeenCalledTimes(2);
    const message = send.mock.calls.find(
      ([args]) => args.to === 'rivera@example.org'
    )?.[0];
    expect(message.text).toContain(
      'Ms. Okafor asked you to approve classroom software for their class at Lincoln High.'
    );
    expect(message.text).not.toContain('Dr. Patel forwarded this to you');
    const token = new URL(
      message.text.match(/http[^\s]+\/free\/admin\/approve\?t=[^\s]+/)[0]
    ).searchParams.get('t')!;
    expect(
      (await peekSignedLink({ token, expectedPurpose: 'ADMIN_APPROVE' })).ok
    ).toBe(true);
  });
  test('additional administrator keeps the first pending approval open', async () => {
    const { app, approval } = await fixture();
    const { mintSignedLink, peekSignedLink } =
      await import('./signed-link.server');
    const old = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_APPROVE',
    });
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: { signedLinkId: old.linkId },
    });
    const input = {
      applicationId: app.id,
      userId: 'approval-test-user',
      currentApprovalId: approval.id,
      newAdminName: 'Ms. Rivera',
      newAdminEmail: 'rivera@example.org',
      newAdminRole: 'Principal',
      request: new Request('http://localhost/test'),
      keepPreviousPending: true,
    };
    expect((await api.forwardApprovalRequest(input)).ok).toBe(true);
    expect(
      (
        await db.freeTierAdminApproval.findUnique({
          where: { id: approval.id },
          select: { status: true },
        })
      )?.status
    ).toBe('PENDING');
    expect(
      (
        await peekSignedLink({
          token: old.token,
          expectedPurpose: 'ADMIN_APPROVE',
        })
      ).ok
    ).toBe(true);
    expect(
      await db.freeTierAdminApproval.count({
        where: { applicationId: app.id, status: 'PENDING' },
      })
    ).toBe(2);
    expect(
      (await db.freeTierApplication.findUniqueOrThrow({ where: { id: app.id } }))
        .adminRedirectCount
    ).toBe(1);
  });
  describe('teacher corrects an undeliverable administrator email', () => {
    async function undeliverable(
      stopReason: 'admin_email_bounced' | 'admin_email_failed' = 'admin_email_bounced'
    ) {
      const { app, approval } = await fixture();
      const { mintSignedLink } = await import('./signed-link.server');
      const approve = await mintSignedLink({
        applicationId: app.id,
        purpose: 'ADMIN_APPROVE',
      });
      const decline = await mintSignedLink({
        applicationId: app.id,
        purpose: 'ADMIN_NOT_RIGHT_PERSON',
      });
      await db.freeTierAdminApproval.update({
        where: { id: approval.id },
        data: {
          signedLinkId: approve.linkId,
          stopReason,
          needsManualFollowUp: true,
          autoRemindersStopped: true,
          nextAutoReminderAt: null,
        },
      });
      await db.freeTierApprovalDelivery.create({
        data: {
          approvalId: approval.id,
          kind: 'admin_reminder',
          sequence: 1,
          availableAt: new Date(+now + api.WEEK_MS),
          payload: 'unused',
        },
      });
      return { app, approval, approve, decline };
    }
    function correction(appId: string, approvalId: string, extra = {}) {
      return {
        applicationId: appId,
        userId: 'approval-test-user',
        currentApprovalId: approvalId,
        newAdminName: 'Dr. Patel',
        newAdminEmail: 'patel.fixed@example.org',
        newAdminRole: 'Principal',
        request: new Request('http://localhost/test'),
        keepPreviousPending: true,
        ...extra,
      };
    }
    test('replaces the bounced request, kills its links and does not count as a forward', async () => {
      const { app, approval, approve, decline } = await undeliverable();
      const { peekSignedLink } = await import('./signed-link.server');
      const { resolveAdminLinkReplacedGate } = await import(
        './admin-link-gate.server'
      );
      const result = await api.forwardApprovalRequest(
        correction(app.id, approval.id)
      );
      expect(result).toMatchObject({ ok: true, queued: true, adminName: 'Dr. Patel' });
      const old = await db.freeTierAdminApproval.findUniqueOrThrow({
        where: { id: approval.id },
      });
      expect(old).toMatchObject({
        status: 'REDIRECTED',
        stopReason: 'admin_email_corrected',
        needsManualFollowUp: false,
        autoRemindersStopped: true,
        nextAutoReminderAt: null,
      });
      expect(old.decidedAt).not.toBeNull();
      expect(
        await db.freeTierApprovalDelivery.count({
          where: { approvalId: approval.id, state: 'QUEUED' },
        })
      ).toBe(0);
      const pending = await db.freeTierAdminApproval.findMany({
        where: { applicationId: app.id, status: 'PENDING' },
      });
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({
        adminEmail: 'patel.fixed@example.org',
        redirectedFromId: approval.id,
        forwardedByRole: 'teacher',
      });
      expect(
        await db.freeTierApprovalDelivery.count({
          where: { approvalId: pending[0]!.id, kind: 'admin_approval', state: 'QUEUED' },
        })
      ).toBe(1);
      expect(
        (await db.freeTierApplication.findUniqueOrThrow({ where: { id: app.id } }))
          .adminRedirectCount
      ).toBe(0);
      for (const [link, purpose] of [
        [approve, 'ADMIN_APPROVE'],
        [decline, 'ADMIN_NOT_RIGHT_PERSON'],
      ] as const) {
        const peek = await peekSignedLink({ token: link.token, expectedPurpose: purpose });
        expect(peek.ok).toBe(false);
        expect(
          await resolveAdminLinkReplacedGate({
            token: link.token,
            peek,
            expectedPurpose: purpose,
          })
        ).toMatchObject({ reason: 'link_replaced', variant: 'forwarded' });
      }
      // A late bounce for the corrected request is ignored.
      const { recordAdminApprovalUndeliverable } = await import(
        './admin-approval-undeliverable.server'
      );
      send.mockClear();
      expect(
        await recordAdminApprovalUndeliverable({
          applicationId: app.id,
          approvalId: approval.id,
          reason: 'bounced',
        })
      ).toMatchObject({ skipped: 'not_pending', teacherNotified: false });
      expect(send).not.toHaveBeenCalled();
    });
    test('correcting one administrator keeps another pending administrator able to approve', async () => {
      const { app, approval } = await fixture();
      const { mintSignedLink, peekSignedLink } = await import('./signed-link.server');
      // Dr. Patel's live email; no reminders so his link stays the current one.
      const patel = await mintSignedLink({ applicationId: app.id, purpose: 'ADMIN_APPROVE' });
      await db.freeTierAdminApproval.update({
        where: { id: approval.id },
        data: {
          signedLinkId: patel.linkId,
          autoRemindersStopped: true,
          nextAutoReminderAt: null,
          nextTeacherFollowUpAt: null,
        },
      });
      const approveToken = (to: string) => {
        const text = send.mock.calls.filter(([args]) => args.to === to).at(-1)?.[0].text;
        return new URL(
          text.match(/http[^\s]+\/free\/admin\/approve\?t=[^\s]+/)[0]
        ).searchParams.get('t')!;
      };
      const live = async (token: string) =>
        (await peekSignedLink({ token, expectedPurpose: 'ADMIN_APPROVE' })).ok;
      expect(
        (
          await api.forwardApprovalRequest(
            correction(app.id, approval.id, { newAdminEmail: 'typo@example.org' })
          )
        ).ok
      ).toBe(true);
      await api.runApprovalJobs(new Date());
      expect(await live(patel.token)).toBe(true);
      const typo = await db.freeTierAdminApproval.findFirstOrThrow({
        where: { applicationId: app.id, status: 'PENDING', adminEmail: 'typo@example.org' },
      });
      const typoToken = approveToken('typo@example.org');
      await db.freeTierAdminApproval.update({
        where: { id: typo.id },
        data: { stopReason: 'admin_email_bounced', needsManualFollowUp: true },
      });
      expect(
        (
          await api.forwardApprovalRequest(
            correction(app.id, typo.id, { newAdminEmail: 'fixed@example.org' })
          )
        ).ok
      ).toBe(true);
      expect(await live(typoToken)).toBe(false);
      expect(await live(patel.token)).toBe(true);
      await api.runApprovalJobs(new Date());
      expect(await live(patel.token)).toBe(true);
      expect(await live(approveToken('fixed@example.org'))).toBe(true);
      expect(
        (
          await db.freeTierAdminApproval.findMany({
            where: { applicationId: app.id, status: 'PENDING' },
            orderBy: { createdAt: 'asc' },
          })
        ).map((row) => row.adminEmail)
      ).toEqual(['patel+approval@example.org', 'fixed@example.org']);
    });
    test('a correction held for manual review still invalidates the old links', async () => {
      const { app, approval, approve } = await undeliverable();
      const { peekSignedLink } = await import('./signed-link.server');
      const result = await api.forwardApprovalRequest(
        correction(app.id, approval.id, { newAdminEmail: 'patel.fixed@gmail.com' })
      );
      expect(result.ok).toBe(true);
      expect(
        (await db.freeTierApplication.findUniqueOrThrow({ where: { id: app.id } }))
          .status
      ).toBe('MANUAL_REVIEW');
      expect(
        (await peekSignedLink({ token: approve.token, expectedPurpose: 'ADMIN_APPROVE' }))
          .ok
      ).toBe(false);
      expect(
        await db.freeTierAdminApproval.count({
          where: { applicationId: app.id, status: 'PENDING' },
        })
      ).toBe(1);
    });
    test('a hard bounce cannot be retried at the same address', async () => {
      const { app, approval } = await undeliverable('admin_email_bounced');
      const result = await api.forwardApprovalRequest(
        correction(app.id, approval.id, { newAdminEmail: 'PATEL+approval@example.org' })
      );
      expect(result).toMatchObject({ ok: false, reason: 'bounced_address' });
      expect(
        (await db.freeTierAdminApproval.findUniqueOrThrow({ where: { id: approval.id } }))
          .status
      ).toBe('PENDING');
    });
    test('a failed send can be retried at the same address', async () => {
      const { app, approval } = await undeliverable('admin_email_failed');
      const result = await api.forwardApprovalRequest(
        correction(app.id, approval.id, { newAdminEmail: 'patel+approval@example.org' })
      );
      expect(result.ok).toBe(true);
      expect(
        (await db.freeTierAdminApproval.findUniqueOrThrow({ where: { id: approval.id } }))
          .stopReason
      ).toBe('admin_email_corrected');
      const pending = await db.freeTierAdminApproval.findMany({
        where: { applicationId: app.id, status: 'PENDING' },
      });
      expect(pending.map((row) => row.adminEmail)).toEqual([
        'patel+approval@example.org',
      ]);
    });
    test('corrections are capped at two and skip the three-forward cap', async () => {
      const { app, approval } = await undeliverable();
      await db.freeTierApplication.update({
        where: { id: app.id },
        data: { adminRedirectCount: 3 },
      });
      let currentId = approval.id;
      for (const email of ['one@example.org', 'two@example.org']) {
        const result = await api.forwardApprovalRequest(
          correction(app.id, currentId, { newAdminEmail: email })
        );
        expect(result.ok).toBe(true);
        const next = await db.freeTierAdminApproval.findFirstOrThrow({
          where: { applicationId: app.id, status: 'PENDING' },
        });
        await db.freeTierAdminApproval.update({
          where: { id: next.id },
          data: { stopReason: 'admin_email_bounced', needsManualFollowUp: true },
        });
        currentId = next.id;
      }
      const capped = await api.forwardApprovalRequest(
        correction(app.id, currentId, { newAdminEmail: 'three@example.org' })
      );
      expect(capped).toMatchObject({ ok: false, reason: 'correction_cap' });
      expect(
        (await db.freeTierAdminApproval.findUniqueOrThrow({ where: { id: currentId } }))
          .status
      ).toBe('PENDING');
      expect(
        (await db.freeTierApplication.findUniqueOrThrow({ where: { id: app.id } }))
          .adminRedirectCount
      ).toBe(3);
      expect(
        await db.freeTierAdminApproval.count({ where: { applicationId: app.id } })
      ).toBe(3);
    });
    test('a repeated submit of the same correction replays; a different one is superseded', async () => {
      const { app, approval } = await undeliverable();
      const input = correction(app.id, approval.id);
      expect((await api.forwardApprovalRequest(input)).ok).toBe(true);
      expect(
        await api.forwardApprovalRequest({
          ...input,
          newAdminEmail: ' Patel.Fixed@Example.org ',
        })
      ).toMatchObject({ ok: true, queued: true, adminName: 'Dr. Patel' });
      expect(
        await api.forwardApprovalRequest({
          ...input,
          newAdminEmail: 'someone.else@example.org',
        })
      ).toMatchObject({ ok: false, reason: 'superseded' });
      expect(
        await api.forwardApprovalRequest({ ...input, userId: 'someone-else' })
      ).toMatchObject({ ok: false });
      expect(
        await db.freeTierAdminApproval.count({
          where: { applicationId: app.id, status: 'PENDING' },
        })
      ).toBe(1);
      expect(
        await db.freeTierAdminApproval.count({ where: { applicationId: app.id } })
      ).toBe(2);
    });
  });
  for (const environment of ['demo', 'production'] as const) {
    for (const actor of [
      'teacher',
      'ADMIN_APPROVE',
      'ADMIN_NOT_RIGHT_PERSON',
    ] as const) {
      test(`${environment} ${actor} forwarding rejects the teacher mailbox and aliases without side effects`, async () => {
        const previousEnvironment = process.env.YAWP_ENVIRONMENT;
        const previousSlug = process.env.PREVIEW_SLUG;
        process.env.YAWP_ENVIRONMENT = environment;
        delete process.env.PREVIEW_SLUG;
        try {
          const { resolveFreeTierRuntimeEnvironment } =
            await import('./usage-budget.server');
          expect(resolveFreeTierRuntimeEnvironment()).toBe(environment);
          const { app, approval } = await fixture();
          const local = `teacher.${crypto.randomUUID()}`;
          const teacherEmail = `${local}+account@googlemail.com`;
          await db.freeTierApplication.update({
            where: { id: app.id },
            data: { email: teacherEmail },
          });
          const { mintSignedLink, peekSignedLink } =
            await import('./signed-link.server');
          const approve = await mintSignedLink({
            applicationId: app.id,
            purpose: 'ADMIN_APPROVE',
          });
          const forward = await mintSignedLink({
            applicationId: app.id,
            purpose: 'ADMIN_NOT_RIGHT_PERSON',
          });
          await db.freeTierAdminApproval.update({
            where: { id: approval.id },
            data: { signedLinkId: approve.linkId },
          });
          // Include an existing queued slot so rejection must preserve, rather
          // than cancel or replace, already scheduled delivery work.
          expect(
            (
              await api.queueManualApprovalReminder({
                applicationId: app.id,
                idempotencyKey: `self-forward-${app.id}`,
                now: new Date(+now + 1000),
              })
            ).ok
          ).toBe(true);
          const snapshot = () =>
            db.freeTierApplication.findUniqueOrThrow({
              where: { id: app.id },
              include: {
                signedLinks: { orderBy: { id: 'asc' } },
                adminApprovals: {
                  orderBy: { id: 'asc' },
                  include: { deliveries: { orderBy: { id: 'asc' } } },
                },
                approvalDecisions: { orderBy: { id: 'asc' } },
                emailLogs: { orderBy: { id: 'asc' } },
              },
            });
          const before = await snapshot();
          for (const newAdminEmail of [
            teacherEmail,
            `  ${teacherEmail.toUpperCase()}  `,
            `${local}@googlemail.com`,
            `${local}+other@googlemail.com`,
            `${local.replaceAll('.', '')}+other@gmail.com`,
            `${local.replaceAll('.', '')}@gmail.com`,
          ]) {
            const input = {
              newAdminName: 'Teacher as administrator',
              newAdminEmail,
              request: new Request('http://localhost/test'),
            };
            const result =
              actor === 'teacher'
                ? await api.forwardApprovalRequest({
                    ...input,
                    applicationId: app.id,
                    currentApprovalId: approval.id,
                    userId: app.userId!,
                  })
                : await api.forwardApprovalByToken({
                    ...input,
                    purpose: actor,
                    token:
                      actor === 'ADMIN_APPROVE' ? approve.token : forward.token,
                  });
            expect(result).toMatchObject({
              ok: false,
              reason: 'same_as_teacher',
            });
            expect(await snapshot()).toEqual(before);
            expect(
              (
                await peekSignedLink({
                  token: approve.token,
                  expectedPurpose: 'ADMIN_APPROVE',
                })
              ).ok
            ).toBe(true);
            expect(
              (
                await peekSignedLink({
                  token: forward.token,
                  expectedPurpose: 'ADMIN_NOT_RIGHT_PERSON',
                })
              ).ok
            ).toBe(true);
            expect(send).toHaveBeenCalledTimes(0);
          }
        } finally {
          if (previousEnvironment === undefined)
            delete process.env.YAWP_ENVIRONMENT;
          else process.env.YAWP_ENVIRONMENT = previousEnvironment;
          if (previousSlug === undefined) delete process.env.PREVIEW_SLUG;
          else process.env.PREVIEW_SLUG = previousSlug;
        }
      });
    }
  }
  test('flag-off, non-target, terminal and forwarded jobs cannot send', async () => {
    const { app } = await fixture();
    await flag('off');
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(send).toHaveBeenCalledTimes(0);
    await flag('targeted', []);
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(send).toHaveBeenCalledTimes(0);
    await flag();
    await db.freeTierApplication.update({
      where: { id: app.id },
      data: { status: 'REJECTED' },
    });
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(send).toHaveBeenCalledTimes(0);
  });
  for (const pause of ['off', 'untargeted'] as const) {
    for (const source of ['auto', 'manual'] as const) {
      test(`${source} delivery resumes when ${pause} rollout pauses after the claim commits`, async () => {
        const { app, approval } = await fixture();
        const clock = new Date(+now + api.WEEK_MS);
        // Isolate the administrator slot from the independent teacher cadence.
        await db.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: { nextTeacherFollowUpAt: new Date(+clock + api.WEEK_MS) },
        });
        const args = {
          applicationId: app.id,
          idempotencyKey: `claim-pause-${pause}-${source}`,
          now: clock,
        };
        if (source === 'manual')
          expect((await api.queueManualApprovalReminder(args)).ok).toBe(true);

        // A fixture-scoped trigger changes rollout in the claim transaction;
        // the dispatch transaction therefore observes the committed pause.
        const trigger = `approval_pause_${crypto.randomUUID().replaceAll('-', '')}`;
        const pausedValue = JSON.stringify({
          mode: pause === 'off' ? 'off' : 'targeted',
          orgIds: [],
        });
        await db.$executeRawUnsafe(`CREATE FUNCTION "${trigger}"() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN
            IF NEW."approvalId" = '${approval.id}' AND NEW.state = 'DELIVERING' AND OLD.state = 'QUEUED' THEN
              UPDATE "Setting" SET value = '${pausedValue}' WHERE name = 'feature_flag.free_tier';
            END IF;
            RETURN NEW;
          END $$`);
        try {
          await db.$executeRawUnsafe(`CREATE TRIGGER "${trigger}" AFTER UPDATE ON "FreeTierApprovalDelivery"
            FOR EACH ROW EXECUTE FUNCTION "${trigger}"()`);
          await api.runApprovalJobs(clock);
          expect(
            (
              await db.setting.findUniqueOrThrow({
                where: { name: 'feature_flag.free_tier' },
              })
            ).value
          ).toBe(pausedValue);
        } finally {
          await db.$executeRawUnsafe(
            `DROP TRIGGER IF EXISTS "${trigger}" ON "FreeTierApprovalDelivery"`
          );
          await db.$executeRawUnsafe(`DROP FUNCTION "${trigger}"()`);
        }
        expect(send).toHaveBeenCalledTimes(0);
        const slot = await db.freeTierApprovalDelivery.findFirstOrThrow({
          where: { approvalId: approval.id, kind: 'admin_reminder' },
          select: { id: true, state: true, attempts: true, attemptedAt: true },
        });
        expect(slot).toMatchObject({
          state: 'QUEUED',
          attempts: 0,
          attemptedAt: null,
        });
        await flag();
        await Promise.all([
          api.runApprovalJobs(clock),
          api.runApprovalJobs(clock),
        ]);
        await api.runApprovalJobs(clock);
        expect(send).toHaveBeenCalledTimes(1);
        expect(
          await db.freeTierApprovalDelivery.findUniqueOrThrow({
            where: { id: slot.id },
          })
        ).toMatchObject({
          state: 'SENT',
          attempts: 1,
          acceptedReminderCount: 1,
        });
        expect(
          await db.freeTierAdminApproval.findUniqueOrThrow({
            where: { id: approval.id },
          })
        ).toMatchObject({ reminderCount: 1, needsManualFollowUp: false });
        if (source === 'manual') {
          const accepted = await api.resendApprovalReminder(args);
          expect(accepted).toMatchObject({
            ok: true,
            reminderCount: 1,
            sentAt: clock,
          });
          expect(await api.resendApprovalReminder(args)).toEqual(accepted);
          expect(send).toHaveBeenCalledTimes(1);
        }
        // A fresh key works at the shared cooldown boundary and is replayable.
        const next = {
          ...args,
          idempotencyKey: `${args.idempotencyKey}-next`,
          now: new Date(+clock + 600000),
        };
        const accepted = await api.resendApprovalReminder(next);
        expect(accepted).toMatchObject({
          ok: true,
          reminderCount: 2,
          sentAt: next.now,
        });
        expect(await api.resendApprovalReminder(next)).toEqual(accepted);
        expect(send).toHaveBeenCalledTimes(2);
      });
    }
  }

  test('confirmed rejection retries without incrementing counts; ambiguous send never repeats', async () => {
    const { approval } = await fixture();
    send.mockImplementationOnce(async () => ({
      status: 'error',
      error: { statusCode: 429, message: 'rate limited' },
    }));
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).reminderCount
    ).toBe(0);
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS + 3600001));
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).reminderCount
    ).toBe(1);
    send.mockImplementation(async () => {
      throw new Error('connection interrupted');
    });
    await api.runApprovalJobs(new Date(+now + 2 * api.WEEK_MS));
    const attempts = send.mock.calls.length;
    await api.runApprovalJobs(new Date(+now + 2 * api.WEEK_MS + 3600001));
    expect(send).toHaveBeenCalledTimes(attempts);
  });
  test('enrollment counts legacy current-admin reminders and uses real first send', async () => {
    const { app, approval } = await fixture();
    const createdAt = new Date(+now - 1000);
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: {
        createdAt,
        firstSentAt: null,
        nextAutoReminderAt: null,
        nextTeacherFollowUpAt: null,
      },
    });
    await db.freeTierEmailLog.create({
      data: {
        applicationId: app.id,
        kind: 'admin_approval',
        toEmail: approval.adminEmail,
        success: true,
        createdAt: now,
      },
    });
    for (let i = 1; i <= 4; i++)
      await db.freeTierEmailLog.create({
        data: {
          applicationId: app.id,
          kind: 'admin_approval_reminder',
          toEmail: approval.adminEmail,
          success: true,
          createdAt: new Date(+now + i * 1000),
        },
      });
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    const row = await db.freeTierAdminApproval.findUniqueOrThrow({
      where: { id: approval.id },
    });
    expect(row.reminderCount).toBe(4);
    expect(row.firstSentAt).toEqual(now);
    expect(row.autoRemindersStopped).toBe(true);
    expect(send).toHaveBeenCalledTimes(1); // Teacher only.
  });
  test('forwarded admin reminder uses pass1 E2f copy when flag is on', async () => {
    await flag('targeted', [organizationId]);
    const { app, approval } = await fixture();
    const { mintSignedLink } = await import('./signed-link.server');
    const forward = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_NOT_RIGHT_PERSON',
    });
    const request = new Request('http://localhost/test');
    expect(
      (
        await api.forwardApprovalByToken({
          token: forward.token,
          newAdminName: 'Rivera',
          newAdminEmail: 'rivera@example.org',
          request,
        })
      ).ok
    ).toBe(true);
    await api.runApprovalJobs(new Date());
    const next = await db.freeTierAdminApproval.findFirstOrThrow({
      where: { applicationId: app.id, status: 'PENDING' },
    });
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'forward-reminder-pass1',
      now: new Date(+now + 601000),
    });
    await api.runApprovalJobs(new Date(+now + 602000));
    const reminder = send.mock.calls
      .map(([args]) => args)
      .find(
        (args) =>
          args.to === 'rivera@example.org' && args.subject.startsWith('Reminder:')
      );
    expect(reminder?.text).toContain(
      "A quick reminder: Dr. Patel forwarded Ms. Okafor's request at Lincoln High to you, and it's still waiting on your approval."
    );
    expect(reminder?.text).not.toContain(
      'This is a reminder about the approval request below.'
    );
    expect(next.id).not.toBe(approval.id);
  });

  test('teacher reroute refresh uses pass1 E3b copy when flag is on', async () => {
    await flag('targeted', [organizationId]);
    const { app, approval } = await fixture();
    expect(
      (
        await api.forwardApprovalRequest({
          applicationId: app.id,
          userId: 'approval-test-user',
          currentApprovalId: approval.id,
          newAdminName: 'Rivera',
          newAdminEmail: 'rivera@example.org',
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(true);
    await db.freeTierSignedLink.updateMany({
      where: { applicationId: app.id },
      data: { expiresAt: new Date(0) },
    });
    await api.runApprovalJobs(new Date());
    const message = send.mock.calls.find(
      ([args]) => args.to === 'rivera@example.org'
    )?.[0];
    expect(message?.text).toContain(
      'Ms. Okafor asked you to approve classroom software for their class at Lincoln High.'
    );
    expect(message?.text).not.toContain('forwarded this to you');
  });

  test('teacher reroute refresh ignores legacy payload with admin-forward lead text', async () => {
    const { app, approval } = await fixture();
    const {
      openApprovalDeliveryPayloadForTests,
      sealApprovalDeliveryPayloadForTests,
    } = api;
    expect(
      (
        await api.forwardApprovalRequest({
          applicationId: app.id,
          userId: 'approval-test-user',
          currentApprovalId: approval.id,
          newAdminName: 'Rivera',
          newAdminEmail: 'rivera@example.org',
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(true);
    const pending = await db.freeTierAdminApproval.findFirstOrThrow({
      where: { applicationId: app.id, status: 'PENDING' },
    });
    const delivery = await db.freeTierApprovalDelivery.findFirstOrThrow({
      where: { approvalId: pending.id, kind: 'admin_approval', state: 'QUEUED' },
    });
    const opened = openApprovalDeliveryPayloadForTests(delivery.payload);
    const legacy = {
      ...opened,
      routedByTeacher: undefined,
      forwardedByAdminName: undefined,
      text: `Dr. Patel forwarded this to you as the right person to approve classroom software for Ms. Okafor at Lincoln High.\n\n${opened.text}`,
    };
    await db.freeTierApprovalDelivery.update({
      where: { id: delivery.id },
      data: {
        payload: sealApprovalDeliveryPayloadForTests(legacy),
      },
    });
    await db.freeTierSignedLink.updateMany({
      where: { applicationId: app.id },
      data: { expiresAt: new Date(0) },
    });
    await api.runApprovalJobs(new Date());
    const message = send.mock.calls.find(
      ([args]) => args.to === 'rivera@example.org'
    )?.[0];
    expect(message?.text).toContain(
      'Ms. Okafor asked you to approve classroom software for their class at Lincoln High.'
    );
    expect(message?.text).not.toContain('forwarded this to you');
  });
  test('outbox refresh preserves pass1 admin forward context when links expire', async () => {
    const { app } = await fixture();
    const { mintSignedLink } = await import('./signed-link.server');
    const forward = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_NOT_RIGHT_PERSON',
    });
    expect(
      (
        await api.forwardApprovalByToken({
          token: forward.token,
          newAdminName: 'Rivera',
          newAdminEmail: 'rivera@example.org',
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(true);
    await db.freeTierSignedLink.updateMany({
      where: { applicationId: app.id },
      data: { expiresAt: new Date(0) },
    });
    await api.runApprovalJobs(new Date());
    const message = send.mock.calls.find(
      ([args]) => args.to === 'rivera@example.org'
    )?.[0];
    expect(message?.text).toContain(
      "Dr. Patel forwarded Ms. Okafor's request at Lincoln High to you."
    );
    expect(message?.subject).toBe('Can you approve Yawp! for Ms. Okafor at Lincoln High?');
  });
  test('replacement link approves; old approval and forward links cannot mutate after forwarding', async () => {
    const { app, approval } = await fixture();
    const { mintSignedLink } = await import('./signed-link.server');
    const { completeSchoolAdminApproval } =
      await import('./approval-flow.server');
    const old = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_APPROVE',
    });
    const oldForward = await mintSignedLink({
      applicationId: app.id,
      purpose: 'ADMIN_NOT_RIGHT_PERSON',
    });
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: { signedLinkId: old.linkId },
    });
    const request = new Request('http://localhost/test');
    const forwarded = await api.forwardApprovalByToken({
      token: oldForward.token,
      newAdminName: 'Rivera',
      newAdminEmail: 'rivera@example.org',
      request,
    });
    expect(forwarded.ok).toBe(true);
    expect(
      (
        await completeSchoolAdminApproval({
          token: old.token,
          adminRole: 'Principal',
          authorized: true,
          request,
        })
      ).ok
    ).toBe(false);
    expect(
      (
        await api.forwardApprovalByToken({
          token: oldForward.token,
          newAdminName: 'Other',
          newAdminEmail: 'other@example.org',
          request,
        })
      ).ok
    ).toBe(false);
    await api.runApprovalJobs(new Date());
    const message = send.mock.calls.find(
      ([args]) => args.to === 'rivera@example.org'
    )?.[0];
    const token = new URL(
      message.text.match(/http[^\s]+\/free\/admin\/approve\?t=[^\s]+/)[0]
    ).searchParams.get('t')!;
    expect(
      (
        await completeSchoolAdminApproval({
          token,
          adminRole: 'Principal',
          authorized: true,
          request,
        })
      ).ok
    ).toBe(true);
    expect(
      (
        await db.freeTierApplication.findUniqueOrThrow({
          where: { id: app.id },
        })
      ).status
    ).toBe('APPROVED');
    const current = await db.freeTierAdminApproval.findFirstOrThrow({
      where: { applicationId: app.id, status: 'APPROVED' },
    });
    expect(current.stopReason).toBe('approved');
    expect(current.nextTeacherFollowUpAt).toBeNull();
  });
  test('flag pauses queued jobs; terminal and replaced jobs are cancelled, with terminal cadence stopped', async () => {
    const { app, approval } = await fixture();
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'pause-me',
      now,
    });
    await flag('off');
    await api.runApprovalJobs(new Date(+now + 1000));
    expect(send).toHaveBeenCalledTimes(0);
    await flag();
    await db.freeTierApplication.update({
      where: { id: app.id },
      data: { status: 'EXPIRED' },
    });
    await api.runApprovalJobs(new Date(+now + 2000));
    expect(send).toHaveBeenCalledTimes(0);
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).nextAutoReminderAt
    ).toBeNull();
    expect(
      await db.freeTierApprovalDelivery.count({
        where: { approvalId: approval.id, state: 'QUEUED' },
      })
    ).toBe(0);
  });
  test('paused expired links are refreshed before sending; delivery claims survive an interrupted worker', async () => {
    const { app, approval } = await fixture();
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'expire-me',
      now,
    });
    await db.freeTierSignedLink.updateMany({
      where: { applicationId: app.id },
      data: { expiresAt: new Date(0) },
    });
    await api.runApprovalJobs(new Date(+now + 1000));
    const message = send.mock.calls[0][0];
    const token = new URL(
      message.text.match(/http[^\s]+\/free\/admin\/approve\?t=[^\s]+/)[0]
    ).searchParams.get('t')!;
    const { peekSignedLink } = await import('./signed-link.server');
    expect(
      (await peekSignedLink({ token, expectedPurpose: 'ADMIN_APPROVE' })).ok
    ).toBe(true);
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'interrupted',
      now: new Date(+now + 601001),
    });
    await db.freeTierApprovalDelivery.updateMany({
      where: { approvalId: approval.id, state: 'QUEUED' },
      data: { state: 'DELIVERING', attemptedAt: now },
    });
    const attempts = send.mock.calls.length;
    await api.runApprovalJobs(new Date(+now + 1200000));
    expect(send).toHaveBeenCalledTimes(attempts);
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).needsManualFollowUp
    ).toBe(true);
  });

  test('more than 100 paused applications/jobs cannot starve an eligible request', async () => {
    const paused = Array.from({ length: 101 }, (_, i) => ({
      id: `a-paused-${i}-${crypto.randomUUID()}`,
      name: 'Paused',
      email: `paused-${crypto.randomUUID()}@example.org`,
      schoolName: 'Local',
      location: 'Local',
      gradeLevel: '11',
      userId: 'approval-test-user',
      organizationId,
      status: 'MANUAL_REVIEW' as const,
    }));
    await db.freeTierApplication.createMany({ data: paused });
    ids.push(...paused.map((a) => a.id));
    const approval = await db.freeTierAdminApproval.create({
      data: {
        applicationId: paused[0].id,
        adminName: 'Paused',
        adminEmail: 'paused@example.org',
        emailCopyVersionHash: 'test',
      },
    });
    await db.freeTierApprovalDelivery.createMany({
      data: Array.from({ length: 101 }, (_, i) => ({
        id: `a-paused-job-${String(i).padStart(3, '0')}-${crypto.randomUUID()}`,
        approvalId: approval.id,
        kind: 'admin_reminder',
        sequence: i,
        availableAt: now,
        payload: 'paused-unreadable',
      })),
    });
    const { approval: eligible } = await fixture();
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: eligible.id },
        })
      ).reminderCount
    ).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
  });
  test('unreadable payload is isolated and does not block the teacher notification', async () => {
    const { app, approval } = await fixture();
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'unreadable',
      now,
    });
    await db.freeTierApprovalDelivery.updateMany({
      where: { approvalId: approval.id },
      data: { payload: 'unreadable' },
    });
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(
      (
        await db.freeTierAdminApproval.findUniqueOrThrow({
          where: { id: approval.id },
        })
      ).needsManualFollowUp
    ).toBe(true);
    expect(
      await db.freeTierApprovalDelivery.count({
        where: { approvalId: approval.id, state: 'UNCERTAIN' },
      })
    ).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('staff decisions serialize with a delivery already in flight, and reject later forwards', async () => {
    const { app, approval } = await fixture();
    await api.queueManualApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'staff-race',
      now,
    });
    let started!: () => void, finish!: () => void;
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    send.mockImplementationOnce(async () => {
      started();
      await gate;
      return { status: 'success', data: { id: 'captured' } };
    });
    const drain = api.runApprovalJobs(new Date(+now + 1000));
    await entered;
    const { decideApplication } =
      await import('~/utils/internal-free-tier-http.server');
    let decided = false;
    const decision = decideApplication({
      id: app.id,
      decision: 'REJECTED',
      decidedByEmail: 'staff@example.org',
      reason: 'Local fixture',
    }).then((result) => {
      decided = true;
      return result;
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(decided).toBe(false);
    finish();
    await drain;
    expect((await decision).status).toBe(200);
    expect(
      (
        await api.forwardApprovalRequest({
          applicationId: app.id,
          userId: 'approval-test-user',
          currentApprovalId: approval.id,
          newAdminName: 'Other',
          newAdminEmail: 'other@example.org',
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(false);
    expect(
      (
        await db.freeTierApplication.findUniqueOrThrow({
          where: { id: app.id },
        })
      ).status
    ).toBe('REJECTED');
  });
  test('existing resend adapter returns actual acceptance and replays without another send', async () => {
    const { app } = await fixture();
    const args = {
      applicationId: app.id,
      idempotencyKey: 'adapter-replay',
      actorEmail: 'staff@example.org',
      now: new Date(+now + 1000),
    };
    const first = await api.resendApprovalReminder(args);
    expect(first).toMatchObject({
      ok: true,
      reminderCount: 1,
      toEmail: 'patel+approval@example.org',
      sentAt: args.now,
    });
    expect(await api.resendApprovalReminder(args)).toEqual(first);
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('re-enabling reconciles legacy sends with delivery logs once and enforces the shared cap', async () => {
    const { app, approval } = await fixture();
    for (let i = 1; i <= 3; i++) {
      expect(
        (
          await api.resendApprovalReminder({
            applicationId: app.id,
            idempotencyKey: `before-pause-${i}`,
            now: new Date(+now + i * 660000),
          })
        ).ok
      ).toBe(true);
    }
    await flag('off');
    const { resendFreeTierAdminApprovalReminder } =
      await import('./approval-flow.server');
    expect(
      (
        await resendFreeTierAdminApprovalReminder({
          applicationId: app.id,
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(true);
    const legacy = await db.freeTierEmailLog.findFirstOrThrow({
      where: {
        applicationId: app.id,
        kind: 'admin_approval_reminder',
        success: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const lastSentAt = new Date(+now + 4 * 660000);
    await db.freeTierEmailLog.update({
      where: { id: legacy.id },
      data: { createdAt: lastSentAt },
    });
    expect(send).toHaveBeenCalledTimes(4);
    await flag();
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(
      await api.queueManualApprovalReminder({
        applicationId: app.id,
        idempotencyKey: 'after-pause',
        now: new Date(+lastSentAt + 660000),
      })
    ).toEqual({ ok: false, reason: 'not_allowed' });
    // Repeated scheduling must not count the three delivery-backed logs twice.
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(
      await db.freeTierAdminApproval.findUniqueOrThrow({
        where: { id: approval.id },
      })
    ).toMatchObject({
      reminderCount: 4,
      lastReminderAt: lastSentAt,
      lastReminderSource: 'manual',
      autoRemindersStopped: true,
      stopReason: 'max_reached',
      needsManualFollowUp: true,
      nextAutoReminderAt: null,
    });
    expect(send).toHaveBeenCalledTimes(5); // Only the teacher follow-up is additional.
  });

  test('legacy accepted-send time enforces the manual cooldown before and at ten minutes', async () => {
    const { app, approval } = await fixture();
    await db.freeTierAdminApproval.update({
      where: { id: approval.id },
      data: { firstSentAt: null },
    });
    await db.freeTierEmailLog.createMany({
      data: [
        {
          applicationId: app.id,
          kind: 'admin_approval',
          toEmail: approval.adminEmail,
          success: true,
          createdAt: now,
        },
        {
          applicationId: app.id,
          kind: 'admin_approval_reminder',
          toEmail: approval.adminEmail,
          success: true,
          createdAt: new Date(+now + 1000),
        },
        // Failed attempts must not change the accepted-send cooldown or count.
        {
          applicationId: app.id,
          kind: 'admin_approval_reminder',
          toEmail: approval.adminEmail,
          success: false,
          createdAt: new Date(+now + 599999),
        },
      ],
    });
    for (const elapsed of [60000, 599999]) {
      expect(
        await api.queueManualApprovalReminder({
          applicationId: app.id,
          idempotencyKey: `too-soon-${elapsed}`,
          now: new Date(+now + 1000 + elapsed),
        })
      ).toEqual({ ok: false, reason: 'rate_limited' });
    }
    const result = await api.resendApprovalReminder({
      applicationId: app.id,
      idempotencyKey: 'at-boundary',
      now: new Date(+now + 601000),
    });
    expect(result).toMatchObject({
      ok: true,
      reminderCount: 2,
      sentAt: new Date(+now + 601000),
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('idempotent replay preserves acceptance count and cadence after later manual and automatic sends', async () => {
    const { app } = await fixture();
    const args = {
      applicationId: app.id,
      idempotencyKey: 'immutable-A',
      now: new Date(+now + 1000),
    };
    const first = await api.resendApprovalReminder(args);
    expect(first).toMatchObject({
      ok: true,
      reminderCount: 1,
      nextAutoReminderAt: new Date(+now + api.WEEK_MS),
    });
    expect(
      (
        await api.resendApprovalReminder({
          ...args,
          idempotencyKey: 'immutable-B',
          now: new Date(+now + 661000),
        })
      ).ok
    ).toBe(true);
    expect(await api.resendApprovalReminder(args)).toEqual(first);
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(await api.resendApprovalReminder(args)).toEqual(first);
    expect(await api.queueManualApprovalReminder(args)).toMatchObject({
      ok: true,
      queued: false,
      reminderCount: 1,
      nextAutoReminderAt: new Date(+now + api.WEEK_MS),
    });
    expect(send).toHaveBeenCalledTimes(4); // Three admin sends and one teacher follow-up.
  });

  test('a queued delivery resumes after the recovered legacy cooldown with its actual acceptance count', async () => {
    const { app, approval } = await fixture();
    const args = {
      applicationId: app.id,
      idempotencyKey: 'queued-before-pause',
      now,
    };
    expect((await api.queueManualApprovalReminder(args)).ok).toBe(true);
    await flag('off');
    const { resendFreeTierAdminApprovalReminder } =
      await import('./approval-flow.server');
    expect(
      (
        await resendFreeTierAdminApprovalReminder({
          applicationId: app.id,
          request: new Request('http://localhost/test'),
        })
      ).ok
    ).toBe(true);
    await db.freeTierEmailLog.updateMany({
      where: {
        applicationId: app.id,
        success: true,
        kind: 'admin_approval_reminder',
      },
      data: { createdAt: new Date(+now + 1000) },
    });
    await flag();
    await api.runApprovalJobs(new Date(+now + 61000));
    expect(send).toHaveBeenCalledTimes(1);
    expect(
      await db.freeTierApprovalDelivery.findFirstOrThrow({
        where: { approvalId: approval.id },
      })
    ).toMatchObject({ state: 'QUEUED' });
    const accepted = await api.resendApprovalReminder({
      ...args,
      now: new Date(+now + 601000),
    });
    expect(accepted).toMatchObject({
      ok: true,
      reminderCount: 2,
      sentAt: new Date(+now + 601000),
    });
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    expect(await api.resendApprovalReminder(args)).toEqual(accepted);
    expect(send).toHaveBeenCalledTimes(4);
  });

  test('acceptance migration backfills older manual and automatic results without mutable approval metadata', async () => {
    const { app, approval } = await fixture();
    const a = {
      applicationId: app.id,
      idempotencyKey: 'backfill-A',
      now: new Date(+now + 1000),
    };
    const original = await api.resendApprovalReminder(a);
    await api.runApprovalJobs(new Date(+now + api.WEEK_MS));
    const b = {
      ...a,
      idempotencyKey: 'backfill-B',
      now: new Date(+now + api.WEEK_MS + 660000),
    };
    const second = await api.resendApprovalReminder(b);
    if (!second.ok) throw new Error('Expected reminder acceptance');
    expect(second).toMatchObject({
      ok: true,
      reminderCount: 3,
      nextAutoReminderAt: null,
    });
    await db.freeTierApprovalDelivery.updateMany({
      where: { approvalId: approval.id },
      data: { acceptedReminderCount: null, acceptedNextAutoReminderAt: null },
    });
    const migration = readFileSync(
      new URL(
        '../../../../../packages/prisma/migrations/20261016221500_approval_delivery_acceptance/migration.sql',
        import.meta.url
      ),
      'utf8'
    );
    // Scope the real backfill statement to this fixture in the shared local DB.
    await db.$executeRawUnsafe(
      migration
        .slice(migration.indexOf('UPDATE "FreeTierApprovalDelivery"'))
        .replace(/;\s*$/, ' AND approval."applicationId" = $1;'),
      app.id
    );
    expect(await api.resendApprovalReminder(a)).toEqual(original);
    // This historical migration reconstructs the original four-reminder policy.
    // Replaying an old acceptance preserves that result, while scheduling uses the new cap.
    expect(await api.resendApprovalReminder(b)).toEqual({
      ...second,
      nextAutoReminderAt: new Date(+now + 2 * api.WEEK_MS),
    });
    expect(send).toHaveBeenCalledTimes(4);
  });
});
