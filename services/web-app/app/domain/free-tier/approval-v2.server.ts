import { canSendApprovalReminder } from './approval-reminders';
import { lockApprovalApplication } from './approval-lock.server';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type {
  Prisma,
  FreeTierApplication,
  FreeTierAdminApproval,
} from '@app/prisma';
import { prisma } from '~/utils/db.server';
import { sendEmail } from '~/utils/email.server';
import { providerMessageIdFromSendResult } from '~/utils/email-provider-message-id';
import { recordAdminApprovalUndeliverable } from './admin-approval-undeliverable.server';
import {
  ADMIN_EMAIL_CORRECTED_STOP,
  ADMIN_EMAIL_FAILED_STOP,
  isAdminEmailUndeliverableStop,
} from './admin-approval-undeliverable-copy';
import { FREE_TIER_FLAG } from '~/domain/feature-flags/feature-flags';
import {
  isFeatureFlagEnabled,
  resolvedFreeTierRollout,
} from '~/domain/feature-flags/feature-flags.server';
import {
  applicationIdFromSignedToken,
  claimSignedLinkInTransaction,
  invalidateOpenAdminApprovalLinks,
  mintSignedLink,
  peekSignedLink,
} from './signed-link.server';
import {
  fetchFreeTierApplicationTerminalGate,
  forwardIdempotentReplay,
  resolveAdminLinkReplacedGate,
  resolveAdminLinkTerminalGate,
} from './admin-link-gate.server';
import { verifiedApplicationIdForAdminToken } from './admin-link-known-request.server';
import { freeTierPublicAppOrigin } from './free-tier-public-url.server';
import { adminApprovalEmailCopyVersionHash } from './email-copy.server';
import {
  adminApprovalUrlsFromEmailBody,
  FORWARD_NOTICE_V2_SUBJECT,
  TEACHER_REMINDER_V2_SUBJECT,
  isOnboardingV2CopyVersion,
  renderForwardNoticeV2Body,
  renderTeacherReminderV2Body,
} from './email-copy';
import {
  buildDesignedAdminApprovalEmail,
  htmlForStoredAdminApprovalEmail,
} from './admin-approval-email.server';
import { sanitizeFreeTierEmailLogPayload } from './email-log-payload.server';
import { plainTextEmailToHtml } from './email-html.server';
import {
  buildTeacherDeniedDesignedEmail,
  buildTeacherForwardedDesignedEmail,
  buildTeacherStillWaitingDesignedEmail,
} from '~/emails/build-free-tier-emails.server';
import {
  evaluateAdminEmailForRuntime,
  ADMIN_EMAIL_CORRECTION_CAP,
  ADMIN_REDIRECT_CHAIN_CAP,
} from './admin-email-rules.server';
import { resolveFreeTierRuntimeEnvironment } from './usage-budget.server';
import { sendManualReviewTeamContact } from './team-contact.server';
import { forwardApprovalSchema } from './approval-waiting';
import { selfAdminEmailError } from './admin-email';
import {
  adminApprovalEmailContextFromStoredMessage,
  mergeAdminApprovalEmailContext,
  resolveAdminApprovalEmailContext,
  type AdminApprovalEmailContext,
} from './admin-approval-email-context.server';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 3600000;
type Tx = Prisma.TransactionClient;
type AppIdentity = Pick<
  FreeTierApplication,
  'id' | 'userId' | 'organizationId'
>;
type Message = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  approveLinkId?: string;
  declineLinkId?: string;
  forwardedByAdminName?: string | null;
  routedByTeacher?: boolean;
};
const fail = (reason: string) => ({ ok: false as const, reason });

/** Fails closed; existing site memberships never enter this rollout. */
export async function isApprovalV2Enabled(app: AppIdentity, db: Tx = prisma) {
  try {
    if (
      !(await isFeatureFlagEnabled(FREE_TIER_FLAG, app.organizationId)) ||
      !app.userId
    )
      return false;
    const paid = await db.orgMembership.findFirst({
      where: {
        userId: app.userId,
        organization: {
          plan: { not: 'FREE_CLASSROOM' },
          id: { not: 'default-org' },
        },
      },
      select: { id: true },
    });
    return !paid;
  } catch {
    return false;
  }
}

function keys() {
  const raw =
    process.env.FREE_TIER_LINK_HMAC_SECRET ||
    (process.env.YAWP_ENVIRONMENT === 'preview'
      ? process.env.PREVIEW_ACCESS_SECRET
      : '');
  if (!raw) throw new Error('Approval link signing is not configured');
  return raw
    .split(',')
    .map((key) =>
      createHash('sha256').update(`approval-outbox:${key.trim()}`).digest()
    );
}
function encrypt(message: Message) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys()[0]!, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(message), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
function decrypt(value: string): Message {
  const data = Buffer.from(value, 'base64');
  for (const key of keys()) {
    try {
      const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      cipher.setAuthTag(data.subarray(12, 28));
      return JSON.parse(
        Buffer.concat([
          cipher.update(data.subarray(28)),
          cipher.final(),
        ]).toString('utf8')
      );
    } catch {
      /* try configured keys */
    }
  }
  throw new Error('Approval delivery payload unavailable');
}
async function adminMessage(
  tx: Tx,
  app: FreeTierApplication,
  approval: FreeTierAdminApproval,
  reminder: boolean,
  emailContext: AdminApprovalEmailContext = {}
): Promise<Message> {
  const approve = await mintSignedLink({
    applicationId: app.id,
    purpose: 'ADMIN_APPROVE',
    tx,
  });
  const decline = await mintSignedLink({
    applicationId: app.id,
    purpose: 'ADMIN_NOT_RIGHT_PERSON',
    tx,
  });
  const base = freeTierPublicAppOrigin();
  const approveUrl = `${base}/free/admin/approve?t=${encodeURIComponent(approve.token)}`;
  const notRightPersonUrl = `${base}/free/admin/not-right-person?t=${encodeURIComponent(decline.token)}`;
  const pass1 = await isFeatureFlagEnabled(
    FREE_TIER_FLAG,
    app.organizationId
  );
  const designed = await buildDesignedAdminApprovalEmail({
    teacherName: app.name,
    teacherEmail: app.email,
    schoolName: app.schoolName,
    approveUrl,
    notRightPersonUrl,
    forwardedByAdminName: emailContext.forwardedByAdminName,
    routedByTeacher: emailContext.routedByTeacher,
    reminder,
    pass1,
  });
  return {
    to: approval.adminEmail,
    subject: designed.subject,
    text: designed.text,
    html: designed.html,
    approveLinkId: approve.linkId,
    declineLinkId: decline.linkId,
    forwardedByAdminName: emailContext.forwardedByAdminName ?? null,
    routedByTeacher: emailContext.routedByTeacher,
  };
}
async function queue(
  tx: Tx,
  approvalId: string,
  kind: string,
  sequence: number,
  now: Date,
  message: Message,
  extra: {
    source?: string;
    actorEmail?: string;
    idempotencyKey?: string;
    replaceExisting?: boolean;
  } = {}
) {
  const { replaceExisting, ...fields } = extra;
  const payload = encrypt(message);
  return tx.freeTierApprovalDelivery.upsert({
    where: { approvalId_kind_sequence: { approvalId, kind, sequence } },
    create: {
      approvalId,
      kind,
      sequence,
      availableAt: now,
      payload,
      ...fields,
    },
    update: replaceExisting
      ? {
          state: 'QUEUED',
          availableAt: now,
          payload,
          error: null,
          attemptedAt: null,
          attempts: 0,
          sentAt: null,
        }
      : {},
  });
}

/** Recover successful legacy sends on every check, including after rollout pauses.
 * A delivery and its email log represent one acceptance, never two reminders. */
async function enroll(
  tx: Tx,
  app: FreeTierApplication,
  approval: FreeTierAdminApproval
) {
  const log = approval.firstSentAt
    ? null
    : await tx.freeTierEmailLog.findFirst({
        where: {
          applicationId: app.id,
          kind: 'admin_approval',
          toEmail: approval.adminEmail,
          success: true,
          createdAt: { gte: approval.createdAt },
        },
        orderBy: { createdAt: 'asc' },
      });
  const firstSentAt = approval.firstSentAt ?? log?.createdAt;
  if (!firstSentAt) return approval;
  const reminders = await tx.freeTierEmailLog.findMany({
    where: {
      applicationId: app.id,
      kind: 'admin_approval_reminder',
      toEmail: approval.adminEmail,
      success: true,
      createdAt: { gte: approval.createdAt },
    },
    orderBy: { createdAt: 'desc' },
  });
  const deliveries = await tx.freeTierApprovalDelivery.findMany({
    where: { approvalId: approval.id, kind: 'admin_reminder', state: 'SENT' },
    select: { id: true, sentAt: true, source: true },
  });
  const accepted = new Map(
    deliveries
      .filter((d) => d.sentAt)
      .map((d) => [d.id, { at: d.sentAt!, source: d.source ?? 'manual' }])
  );
  for (const reminder of reminders) {
    const payload = reminder.payload;
    const deliveryId =
      payload &&
      typeof payload === 'object' &&
      !Array.isArray(payload) &&
      typeof payload.deliveryId === 'string'
        ? payload.deliveryId
        : null;
    const source =
      payload &&
      typeof payload === 'object' &&
      !Array.isArray(payload) &&
      payload.source === 'auto'
        ? 'auto'
        : 'manual';
    const key = deliveryId ?? `log:${reminder.id}`;
    if (!accepted.has(key))
      accepted.set(key, { at: reminder.createdAt, source });
  }
  const last = [...accepted.values()].sort((a, b) => +b.at - +a.at)[0];
  const count = Math.max(approval.reminderCount, accepted.size);
  const stopped = !canSendApprovalReminder(count);
  const recoveredLast =
    last && (!approval.lastReminderAt || +last.at > +approval.lastReminderAt);
  const enrolling = !approval.firstSentAt;
  if (
    !enrolling &&
    count === approval.reminderCount &&
    !recoveredLast &&
    !(stopped && !approval.autoRemindersStopped)
  )
    return approval;
  return tx.freeTierAdminApproval.update({
    where: { id: approval.id },
    data: {
      firstSentAt,
      reminderCount: count,
      ...(recoveredLast
        ? { lastReminderAt: last.at, lastReminderSource: last.source }
        : {}),
      ...(enrolling
        ? {
            nextAutoReminderAt: new Date(+firstSentAt + WEEK_MS),
            nextTeacherFollowUpAt: new Date(+firstSentAt + WEEK_MS),
          }
        : {}),
      ...(stopped
        ? {
            autoRemindersStopped: true,
            stopReason:
              approval.stopReason === 'manual' ? 'manual' : 'max_reached',
            needsManualFollowUp: true,
            nextAutoReminderAt: null,
          }
        : {}),
    },
  });
}
/**
 * An operator verified a held (MANUAL_REVIEW) administrator in Yawp! Internal.
 * Queue the approval request the hold skipped, through the durable outbox, so
 * the administrator decides (Brian, 11/25). Caller holds the application lock.
 */
export async function queueHeldAdminApprovalInTransaction(
  tx: Tx,
  app: FreeTierApplication,
  approval: FreeTierAdminApproval,
  now = new Date()
) {
  const emailContext = await resolveAdminApprovalEmailContext(approval, tx, {
    organizationId: app.organizationId,
  });
  const message = await adminMessage(tx, app, approval, false, emailContext);
  await tx.freeTierAdminApproval.update({
    where: { id: approval.id },
    data: { signedLinkId: message.approveLinkId },
  });
  await queue(tx, approval.id, 'admin_approval', 0, now, message);
}

/**
 * Approve links held by other still-pending administrators, so replacing or
 * re-sending one request does not stop another from approving. Decline links
 * are not stored per request and still act on the newest request, so they are
 * not kept.
 */
async function otherPendingApproveLinkIds(
  tx: Tx,
  applicationId: string,
  exceptApprovalId: string
) {
  const rows = await tx.freeTierAdminApproval.findMany({
    where: {
      applicationId,
      status: 'PENDING',
      id: { not: exceptApprovalId },
      signedLinkId: { not: null },
    },
    select: { signedLinkId: true },
  });
  return rows.map((row) => row.signedLinkId!);
}

export async function getApprovalWaitingDetails(app: AppIdentity) {
  if (!(await isApprovalV2Enabled(app))) return null;
  const approval = await prisma.freeTierAdminApproval.findFirst({
    where: { applicationId: app.id, status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      adminName: true,
      adminEmail: true,
      adminRole: true,
      autoRemindersStopped: true,
      stopReason: true,
      createdAt: true,
      firstSentAt: true,
    },
  });
  if (!approval)
    return { enabled: true as const, approval: null, firstSentAt: null };
  const log = approval.firstSentAt
    ? null
    : await prisma.freeTierEmailLog.findFirst({
        where: {
          applicationId: app.id,
          kind: 'admin_approval',
          toEmail: approval.adminEmail,
          success: true,
          createdAt: { gte: approval.createdAt },
        },
        orderBy: { createdAt: 'asc' },
      });
  return {
    enabled: true as const,
    approval,
    firstSentAt: approval.firstSentAt ?? log?.createdAt ?? null,
  };
}

export async function forwardApprovalRequest(args: {
  applicationId: string;
  currentApprovalId: string;
  userId?: string;
  token?: string;
  newAdminName: string;
  newAdminEmail: string;
  newAdminRole?: string;
  request: Request;
  tokenPurpose?: 'ADMIN_APPROVE' | 'ADMIN_NOT_RIGHT_PERSON';
  /** When true (teacher additional-administrator flow), prior pending rows stay open. */
  keepPreviousPending?: boolean;
}) {
  const parsed = forwardApprovalSchema.safeParse({
    newAdminName: args.newAdminName,
    newAdminEmail: args.newAdminEmail,
    newAdminRole: args.newAdminRole?.trim() || 'Administrator',
  });
  if (!parsed.success)
    return {
      ...fail('validation'),
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  const result = await prisma.$transaction(async (tx) => {
    await lockApprovalApplication(tx, args.applicationId);
    const app = await tx.freeTierApplication.findUnique({
      where: { id: args.applicationId },
    });
    if (!app || !(await isApprovalV2Enabled(app, tx)))
      return fail('not_allowed');
    const pass1 = await isFeatureFlagEnabled(
      FREE_TIER_FLAG,
      app.organizationId
    );
    const copyHash = await adminApprovalEmailCopyVersionHash(pass1);
    if (app.status === 'APPROVED') {
      return {
        ok: false as const,
        reason: 'already_approved' as const,
        schoolName: app.schoolName,
      };
    }
    if (app.status === 'REJECTED' || app.status === 'EXPIRED') {
      return {
        ok: false as const,
        reason: 'declined' as const,
        schoolName: app.schoolName,
      };
    }
    if (app.status !== 'SENT' && app.status !== 'MANUAL_REVIEW')
      return fail('already_decided');
    let pending = await tx.freeTierAdminApproval.findFirst({
      where: { applicationId: app.id, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    let afterAdminDeny = false;
    if (!pending || pending.id !== args.currentApprovalId) {
      // A repeated submit of a correction that already replaced this request.
      if (
        pending &&
        args.userId &&
        app.userId === args.userId &&
        pending.redirectedFromId === args.currentApprovalId &&
        pending.adminEmail.toLowerCase() === parsed.data.newAdminEmail &&
        (await tx.freeTierAdminApproval.findFirst({
          where: {
            id: args.currentApprovalId,
            applicationId: app.id,
            status: 'REDIRECTED',
            stopReason: ADMIN_EMAIL_CORRECTED_STOP,
          },
          select: { id: true },
        }))
      ) {
        return {
          ok: true as const,
          queued: true as const,
          adminName: pending.adminName,
        };
      }
      const denied = await tx.freeTierAdminApproval.findFirst({
        where: {
          applicationId: app.id,
          id: args.currentApprovalId,
          status: 'DENIED',
        },
      });
      if (!denied || pending) return fail('superseded');
      pending = denied;
      afterAdminDeny = true;
    }
    if (args.userId ? app.userId !== args.userId : !args.token)
      return fail('not_allowed');
    // A teacher fixing a request whose email bounced or failed replaces it
    // instead of adding a second request. Capped apart from the forward chain.
    const correcting =
      !!args.userId &&
      !afterAdminDeny &&
      isAdminEmailUndeliverableStop(pending.stopReason);
    if (correcting) {
      const corrections = await tx.freeTierAdminApproval.count({
        where: {
          applicationId: app.id,
          status: 'REDIRECTED',
          stopReason: ADMIN_EMAIL_CORRECTED_STOP,
        },
      });
      if (corrections >= ADMIN_EMAIL_CORRECTION_CAP)
        return fail('correction_cap');
    } else if (app.adminRedirectCount >= ADMIN_REDIRECT_CHAIN_CAP)
      return fail('chain_cap');
    const { newAdminEmail, newAdminName, newAdminRole } = parsed.data;
    // Reject the teacher mailbox before demo's review bypass or any token claim.
    if (selfAdminEmailError(app.email, newAdminEmail))
      return fail('same_as_teacher');
    const duplicatePending = args.keepPreviousPending
      ? await tx.freeTierAdminApproval.findFirst({
          where: {
            applicationId: app.id,
            status: 'PENDING',
            adminEmail: newAdminEmail,
            ...(correcting ? { id: { not: pending.id } } : {}),
          },
          select: { id: true },
        })
      : null;
    // A hard bounce cannot be retried at the same address; our own send
    // failure can.
    if (
      correcting &&
      pending.stopReason !== ADMIN_EMAIL_FAILED_STOP &&
      newAdminEmail === pending.adminEmail.toLowerCase()
    )
      return fail('bounced_address');
    if (
      duplicatePending ||
      (!correcting &&
        !args.keepPreviousPending &&
        newAdminEmail === pending.adminEmail)
    )
      return fail('same_administrator');
    const rules = evaluateAdminEmailForRuntime(
      {
        teacherEmail: app.email,
        adminEmail: newAdminEmail,
        schoolName: app.schoolName,
      },
      resolveFreeTierRuntimeEnvironment()
    );
    if (!args.userId && args.token) {
      const claimed = await claimSignedLinkInTransaction(tx, {
        token: args.token,
        expectedPurpose: args.tokenPurpose ?? 'ADMIN_NOT_RIGHT_PERSON',
      });
      if (!claimed.ok || claimed.applicationId !== app.id)
        return fail('invalid');
      if (
        args.tokenPurpose === 'ADMIN_APPROVE' &&
        pending.signedLinkId !== claimed.linkId
      )
        throw new Error('Superseded approval link');
    }
    const now = new Date();
    const replacePrevious =
      (correcting || !args.keepPreviousPending) && !afterAdminDeny;
    if (replacePrevious) {
      const stopReason = correcting ? ADMIN_EMAIL_CORRECTED_STOP : 'forwarded';
      await tx.freeTierAdminApproval.update({
        where: { id: pending.id },
        data: {
          status: 'REDIRECTED',
          decidedAt: now,
          autoRemindersStopped: true,
          stopReason,
          nextAutoReminderAt: null,
          nextTeacherFollowUpAt: null,
          ...(correcting ? { needsManualFollowUp: false } : {}),
        },
      });
      await tx.freeTierApprovalDelivery.updateMany({
        where: { approvalId: pending.id, state: 'QUEUED' },
        data: { state: 'CANCELLED', error: stopReason },
      });
      await invalidateOpenAdminApprovalLinks(
        tx,
        app.id,
        correcting
          ? {
              exceptLinkIds: await otherPendingApproveLinkIds(
                tx,
                app.id,
                pending.id
              ),
            }
          : undefined
      );
    }
    const next = await tx.freeTierAdminApproval.create({
      data: {
        applicationId: app.id,
        adminName: newAdminName,
        adminEmail: newAdminEmail,
        adminRole: newAdminRole,
        redirectedFromId: pending.id,
        forwardedByRole: args.userId ? 'teacher' : 'admin',
        emailCopyVersionHash: copyHash,
      },
    });
    if (!rules.manualReview) {
      const pass1 = await isFeatureFlagEnabled(
        FREE_TIER_FLAG,
        app.organizationId
      );
      const forwardContext: AdminApprovalEmailContext = pass1
        ? args.userId != null
          ? { routedByTeacher: true }
          : { forwardedByAdminName: pending.adminName }
        : { forwardedByAdminName: pending.adminName };
      const message = await adminMessage(tx, app, next, false, forwardContext);
      await tx.freeTierAdminApproval.update({
        where: { id: next.id },
        data: { signedLinkId: message.approveLinkId },
      });
      await queue(tx, next.id, 'admin_approval', 0, now, message);
    }
    await queue(tx, next.id, 'forward_notice', 0, now, isOnboardingV2CopyVersion(app.releaseEmailCopyVersion)
      ? {
          to: app.email,
          subject: FORWARD_NOTICE_V2_SUBJECT,
          text: renderForwardNoticeV2Body({
            teacherName: app.name,
            adminName: newAdminName,
            adminEmail: newAdminEmail,
            manualReview: rules.manualReview,
            pendingUrl: `${freeTierPublicAppOrigin()}/app/free-tier/pending`,
          }),
        }
      : {
      to: app.email,
      subject: 'Your Yawp! approval request was forwarded',
      text: `Hi ${app.name},\n\nYour approval request is now with ${newAdminName} (${newAdminEmail}). ${rules.manualReview ? 'Our team is reviewing the new request.' : 'We will let you know when they approve.'}\n\nView your request: ${freeTierPublicAppOrigin()}/app/free-tier/pending`,
    });
    await tx.freeTierApplication.update({
      where: { id: app.id },
      data: {
        status: rules.manualReview ? 'MANUAL_REVIEW' : 'SENT',
        ...(correcting ? {} : { adminRedirectCount: { increment: 1 } }),
      },
    });
    return {
      ok: true as const,
      queued: true as const,
      adminName: newAdminName,
      ...(rules.manualReview
        ? {
            manualReviewTeamContact: {
              applicationId: app.id,
              teacherName: app.name,
              teacherEmail: app.email,
              schoolName: app.schoolName,
              adminName: newAdminName,
              adminEmail: newAdminEmail,
              holdReason: rules.reason,
            },
          }
        : {}),
    };
  });
  if (result.ok && 'manualReviewTeamContact' in result && result.manualReviewTeamContact) {
    await sendManualReviewTeamContact(result.manualReviewTeamContact);
  }
  if (result.ok && 'queued' in result) {
    return {
      ok: true as const,
      queued: true as const,
      adminName: result.adminName,
    };
  }
  return result;
}

/** Token authorization is rechecked inside the locked mutation. */
export async function forwardApprovalByToken(args: {
  token: string;
  purpose?: 'ADMIN_APPROVE' | 'ADMIN_NOT_RIGHT_PERSON';
  newAdminName: string;
  newAdminEmail: string;
  newAdminRole?: string;
  request: Request;
}) {
  const parsed = forwardApprovalSchema.safeParse({
    newAdminName: args.newAdminName,
    newAdminEmail: args.newAdminEmail,
    newAdminRole: args.newAdminRole?.trim() || 'Administrator',
  });
  if (!parsed.success) {
    return {
      ...fail('validation'),
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const purpose = args.purpose ?? 'ADMIN_NOT_RIGHT_PERSON';
  const earlyAppId = await verifiedApplicationIdForAdminToken(
    args.token,
    purpose
  );
  if (earlyAppId) {
    const gate = await fetchFreeTierApplicationTerminalGate(earlyAppId);
    if (gate) return { ok: false as const, ...gate };
  }
  if (
    await forwardIdempotentReplay({
      token: args.token,
      newAdminName: parsed.data.newAdminName,
      newAdminEmail: parsed.data.newAdminEmail,
    })
  ) {
    return { ok: true as const, idempotent: true as const };
  }

  const peek = await peekSignedLink({
    token: args.token,
    expectedPurpose: purpose,
  });
  if (!peek.ok) {
    if (
      peek.reason === 'used' &&
      (await forwardIdempotentReplay({
        token: args.token,
        newAdminName: parsed.data.newAdminName,
        newAdminEmail: parsed.data.newAdminEmail,
      }))
    ) {
      return { ok: true as const, idempotent: true as const };
    }
    const purpose = args.purpose ?? 'ADMIN_NOT_RIGHT_PERSON';
    const gate = await resolveAdminLinkTerminalGate({
      token: args.token,
      peek,
      expectedPurpose: purpose,
    });
    if (gate) return { ok: false as const, ...gate };
    const replaced = await resolveAdminLinkReplacedGate({
      token: args.token,
      peek,
      expectedPurpose: purpose,
    });
    if (replaced) return { ok: false as const, ...replaced };
    return peek;
  }

  const gate = await fetchFreeTierApplicationTerminalGate(peek.applicationId);
  if (gate) return { ok: false as const, ...gate };

  const pending = await prisma.freeTierAdminApproval.findFirst({
    where: { applicationId: peek.applicationId, status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!pending) {
    const lateGate = await fetchFreeTierApplicationTerminalGate(peek.applicationId);
    if (lateGate) return { ok: false as const, ...lateGate };
    return fail('not_allowed');
  }
  return forwardApprovalRequest({
    ...args,
    newAdminName: parsed.data.newAdminName,
    newAdminEmail: parsed.data.newAdminEmail,
    newAdminRole: parsed.data.newAdminRole,
    tokenPurpose: args.purpose,
    applicationId: peek.applicationId,
    currentApprovalId: pending.id,
  });
}

export async function queueManualApprovalReminder(args: {
  applicationId: string;
  idempotencyKey: string;
  actorEmail?: string;
  now?: Date;
}) {
  const now = args.now ?? new Date();
  if (!args.idempotencyKey || args.idempotencyKey.length > 200)
    return fail('invalid');
  return prisma.$transaction(async (tx) => {
    await lockApprovalApplication(tx, args.applicationId);
    const app = await tx.freeTierApplication.findUnique({
      where: { id: args.applicationId },
    });
    if (!app || !(await isApprovalV2Enabled(app, tx))) return fail('flag_off');
    if (app.status !== 'SENT') return fail('not_allowed');
    let approval = await tx.freeTierAdminApproval.findFirst({
      where: { applicationId: app.id, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (!approval) return fail('already_decided');
    approval = await enroll(tx, app, approval);
    const replay = await tx.freeTierApprovalDelivery.findUnique({
      where: { idempotencyKey: args.idempotencyKey },
    });
    if (replay)
      return replay.approvalId === approval.id
        ? {
            ok: true as const,
            queued: replay.state !== 'SENT',
            deliveryId: replay.id,
            reminderCount:
              replay.state === 'SENT'
                ? replay.acceptedReminderCount!
                : approval.reminderCount,
            nextAutoReminderAt:
              replay.state === 'SENT'
                ? replay.acceptedNextAutoReminderAt
                : approval.nextAutoReminderAt,
          }
        : fail('invalid');
    if (
      !approval.firstSentAt ||
      approval.needsManualFollowUp ||
      !canSendApprovalReminder(approval.reminderCount)
    )
      return fail('not_allowed');
    const previous = await tx.freeTierApprovalDelivery.findFirst({
      where: { approvalId: approval.id, kind: 'admin_reminder' },
      orderBy: { createdAt: 'desc' },
    });
    if (
      (approval.lastReminderAt && +now - +approval.lastReminderAt < 600000) ||
      (previous &&
        (previous.state === 'QUEUED' ||
          previous.state === 'DELIVERING' ||
          +now - +(previous.sentAt ?? previous.createdAt) < 600000))
    )
      return fail('rate_limited');
    const pass1 = await isFeatureFlagEnabled(FREE_TIER_FLAG, app.organizationId);
    const message = await adminMessage(
      tx,
      app,
      approval,
      true,
      pass1
        ? await resolveAdminApprovalEmailContext(approval, tx, {
            organizationId: app.organizationId,
          })
        : {}
    );
    const job = await queue(
      tx,
      approval.id,
      'admin_reminder',
      approval.reminderCount + 1,
      now,
      message,
      {
        source: 'manual',
        actorEmail: args.actorEmail,
        idempotencyKey: args.idempotencyKey,
      }
    );
    return {
      ok: true as const,
      queued: true as const,
      deliveryId: job.id,
      reminderCount: approval.reminderCount,
      nextAutoReminderAt: approval.nextAutoReminderAt,
    };
  });
}

/** Compatibility adapter for existing callers and the I1 staff resend endpoint.
 * Success means accepted by the provider, never merely queued. */
export async function resendApprovalReminder(args: {
  applicationId: string;
  idempotencyKey: string;
  actorEmail?: string;
  now?: Date;
}) {
  const now = args.now ?? new Date();
  const queued = await queueManualApprovalReminder({ ...args, now });
  if (!queued.ok) return queued;
  await deliverJob(queued.deliveryId, now);
  const delivery = await prisma.freeTierApprovalDelivery.findUniqueOrThrow({
    where: { id: queued.deliveryId },
    include: { approval: true },
  });
  if (delivery.state !== 'SENT' || !delivery.sentAt)
    return fail(
      delivery.state === 'CANCELLED' ? 'not_allowed' : 'email_failed'
    );
  return {
    ok: true as const,
    sentAt: delivery.sentAt,
    reminderCount: delivery.acceptedReminderCount!,
    toEmail: delivery.approval.adminEmail,
    nextAutoReminderAt: delivery.acceptedNextAutoReminderAt,
  };
}

async function scheduleApplication(applicationId: string, now: Date) {
  await prisma.$transaction(async (tx) => {
    await lockApprovalApplication(tx, applicationId);
    const app = await tx.freeTierApplication.findUnique({
      where: { id: applicationId },
    });
    if (!app || !(await isApprovalV2Enabled(app, tx))) return;
    let approval = await tx.freeTierAdminApproval.findFirst({
      where: { applicationId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (!approval) return;
    if (app.status !== 'SENT') {
      if (['APPROVED', 'REJECTED', 'EXPIRED'].includes(app.status)) {
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: {
            autoRemindersStopped: true,
            stopReason: app.status === 'APPROVED' ? 'approved' : 'manual',
            nextAutoReminderAt: null,
            nextTeacherFollowUpAt: null,
          },
        });
        await tx.freeTierApprovalDelivery.updateMany({
          where: { approvalId: approval.id, state: 'QUEUED' },
          data: { state: 'CANCELLED', error: 'not_pending' },
        });
      }
      return;
    }
    approval = await enroll(tx, app, approval);
    if (!approval.firstSentAt) return;
    if (
      !approval.autoRemindersStopped &&
      canSendApprovalReminder(approval.reminderCount) &&
      approval.nextAutoReminderAt &&
      +approval.nextAutoReminderAt <= +now &&
      (!approval.lastReminderAt || +now - +approval.lastReminderAt >= 600000)
    ) {
      const existing = await tx.freeTierApprovalDelivery.findUnique({
        where: {
          approvalId_kind_sequence: {
            approvalId: approval.id,
            kind: 'admin_reminder',
            sequence: approval.reminderCount + 1,
          },
        },
      });
      if (!existing) {
        const pass1 = await isFeatureFlagEnabled(
          FREE_TIER_FLAG,
          app.organizationId
        );
        await queue(
          tx,
          approval.id,
          'admin_reminder',
          approval.reminderCount + 1,
          now,
          await adminMessage(
            tx,
            app,
            approval,
            true,
            pass1
              ? await resolveAdminApprovalEmailContext(approval, tx, {
                  organizationId: app.organizationId,
                })
              : {}
          ),
          { source: 'auto' }
        );
      }
    }
    if (
      approval.nextTeacherFollowUpAt &&
      +approval.nextTeacherFollowUpAt <= +now
    ) {
      await queue(
        tx,
        approval.id,
        'teacher_followup',
        approval.teacherFollowUpCount + 1,
        now,
        isOnboardingV2CopyVersion(app.releaseEmailCopyVersion)
          ? {
              to: app.email,
              subject: TEACHER_REMINDER_V2_SUBJECT,
              text: renderTeacherReminderV2Body({
                teacherName: app.name,
                adminName: approval.adminName,
                pendingUrl: `${freeTierPublicAppOrigin()}/app/free-tier/pending`,
              }),
            }
          : {
          to: app.email,
          subject: 'Your Yawp! classroom approval request',
          text: `Hi ${app.name},\n\nYour request is waiting for ${approval.adminName}. You can email your administrator directly or forward the request to the right person.\n\nView your request: ${freeTierPublicAppOrigin()}/app/free-tier/pending`,
        }
      );
    }
  });
}

async function allowedToDeliver(
  tx: Tx,
  job: { kind: string; approvalId: string },
  approval: FreeTierAdminApproval,
  app: FreeTierApplication,
  now: Date
) {
  // Callers check rollout eligibility before entering this status check.
  if (job.kind === 'teacher_deny') {
    return (
      approval.status === 'DENIED' &&
      approval.id === job.approvalId &&
      (app.status === 'SENT' || app.status === 'MANUAL_REVIEW')
    );
  }
  if (approval.status !== 'PENDING') return false;
  const current = await tx.freeTierAdminApproval.findFirst({
    where: { applicationId: app.id, status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (current?.id !== approval.id) return false;
  if (job.kind === 'forward_notice')
    return app.status === 'SENT' || app.status === 'MANUAL_REVIEW';
  return (
    app.status === 'SENT' &&
    (job.kind !== 'admin_reminder' ||
      (!approval.autoRemindersStopped &&
        canSendApprovalReminder(approval.reminderCount) &&
        (!approval.lastReminderAt ||
          +now - +approval.lastReminderAt >= 600000)))
  );
}

/** How long a teacher's denial email waits before it goes out. */
export const TEACHER_DENY_EMAIL_DELAY_MS = 60 * 60 * 1000;

export async function queueTeacherDenyEmailInTransaction(
  tx: Tx,
  args: {
    approvalId: string;
    now: Date;
    teacherEmail: string;
    teacherName: string;
    schoolName: string;
    adminName: string;
    chainCapReached: boolean;
  }
) {
  const statusUrl = `${freeTierPublicAppOrigin()}/app/free-tier/pending?ask=1`;
  const designed = await buildTeacherDeniedDesignedEmail({
    teacherName: args.teacherName,
    adminName: args.adminName,
    schoolName: args.schoolName,
    statusUrl,
    chainCapReached: args.chainCapReached,
  });
  // Held back so an admin who reopens the request soon after denying it
  // (see reopenDeniedSchoolAdminApproval) never sends the teacher a denial.
  const sendAt = new Date(+args.now + TEACHER_DENY_EMAIL_DELAY_MS);
  return queue(
    tx,
    args.approvalId,
    'teacher_deny',
    1,
    sendAt,
    {
      to: args.teacherEmail,
      subject: designed.subject,
      text: designed.text,
      html: designed.html,
    },
    // A reopen cancels the first row. Denying again must schedule a new send.
    { replaceExisting: true }
  );
}

export async function flushTeacherDenyEmail(approvalId: string, now = new Date()) {
  const job = await prisma.freeTierApprovalDelivery.findUnique({
    where: {
      approvalId_kind_sequence: {
        approvalId,
        kind: 'teacher_deny',
        sequence: 1,
      },
    },
    select: { id: true, state: true, availableAt: true },
  });
  if (!job || job.state !== 'QUEUED' || +job.availableAt > +now) return;
  await deliverJob(job.id, now);
}
async function deliverJob(id: string, now: Date) {
  const claimed = await prisma.$transaction(async (tx) => {
    const initial = await tx.freeTierApprovalDelivery.findUnique({
      where: { id },
      include: { approval: true },
    });
    if (!initial) return false;
    await lockApprovalApplication(tx, initial.approval.applicationId);
    const job = await tx.freeTierApprovalDelivery.findUniqueOrThrow({
      where: { id },
      include: { approval: { include: { application: true } } },
    });
    if (job.state !== 'QUEUED' || +job.availableAt > +now) return false;
    if (!(await isApprovalV2Enabled(job.approval.application, tx)))
      return false;
    const approval = await enroll(tx, job.approval.application, job.approval);
    if (
      !(await allowedToDeliver(
        tx,
        job,
        approval,
        job.approval.application,
        now
      ))
    ) {
      // The job query already excludes paused rollout targets. Terminal and
      // replaced approvals cannot remain at the front of the delivery queue.
      if (
        job.approval.status !== 'PENDING' ||
        !['SENT', 'MANUAL_REVIEW'].includes(job.approval.application.status)
      )
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: { state: 'CANCELLED', error: 'not_eligible' },
        });
      return false;
    }
    // Paused/rejected jobs can outlive signed-link TTL. Refresh only a queued
    // never-accepted message, while holding the same application lock.
    let message: Message;
    try {
      message = decrypt(job.payload);
    } catch {
      await tx.freeTierApprovalDelivery.update({
        where: { id },
        data: { state: 'UNCERTAIN', error: 'payload_unavailable' },
      });
      await tx.freeTierAdminApproval.update({
        where: { id: job.approvalId },
        data: {
          needsManualFollowUp: true,
          autoRemindersStopped: true,
          stopReason: 'manual',
          nextAutoReminderAt: null,
        },
      });
      return false;
    }
    if (message.approveLinkId) {
      const link = await tx.freeTierSignedLink.findUnique({
        where: { id: message.approveLinkId },
        select: { expiresAt: true, usedAt: true },
      });
      if (!link || link.usedAt || +link.expiresAt <= Date.now() + HOUR_MS) {
        const pass1 = await isFeatureFlagEnabled(
          FREE_TIER_FLAG,
          job.approval.application.organizationId
        );
        let emailContext: AdminApprovalEmailContext = {};
        if (pass1) {
          const storedContext = adminApprovalEmailContextFromStoredMessage(
            message
          );
          const approvalContext = await resolveAdminApprovalEmailContext(
            job.approval,
            tx,
            { organizationId: job.approval.application.organizationId }
          );
          emailContext = mergeAdminApprovalEmailContext(
            approvalContext,
            storedContext
          );
        }
        const refreshed = await adminMessage(
          tx,
          job.approval.application,
          job.approval,
          job.kind === 'admin_reminder',
          emailContext
        );
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: { payload: encrypt(refreshed) },
        });
        if (job.kind === 'admin_approval')
          await tx.freeTierAdminApproval.update({
            where: { id: job.approvalId },
            data: { signedLinkId: refreshed.approveLinkId },
          });
      }
    }
    await tx.freeTierApprovalDelivery.update({
      where: { id },
      data: {
        state: 'DELIVERING',
        attemptedAt: now,
        attempts: { increment: 1 },
      },
    });
    return true;
  });
  if (!claimed) return;
  let providerMessageId: string | null = null;
  // A thrown send is ambiguous: the provider may already have accepted it.
  // Only a finished client rejection is safe to describe as undelivered.
  let providerClientRejected = false;
  let undeliverableNotice: {
    applicationId: string;
    approvalId: string;
    reason: 'failed';
  } | null = null;
  // The claim is durable before sending. A process crash cannot trigger replay.
  await prisma.$transaction(
    async (tx) => {
      const initial = await tx.freeTierApprovalDelivery.findUniqueOrThrow({
        where: { id },
        include: { approval: true },
      });
      await lockApprovalApplication(tx, initial.approval.applicationId);
      const job = await tx.freeTierApprovalDelivery.findUniqueOrThrow({
        where: { id },
        include: { approval: { include: { application: true } } },
      });
      const app = job.approval.application;
      if (job.state !== 'DELIVERING') return;
      const rolloutEnabled = await isApprovalV2Enabled(app, tx);
      const approval = rolloutEnabled
        ? await enroll(tx, app, job.approval)
        : job.approval;
      if (!rolloutEnabled || !(await isApprovalV2Enabled(app, tx))) {
        // This worker has not contacted the provider. A rollout/targeting pause
        // must retain the unique slot and must not consume a provider attempt.
        // Requeue only here; abandoned or ambiguous claims remain UNCERTAIN.
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: {
            state: 'QUEUED',
            attemptedAt: null,
            attempts: { decrement: 1 },
            error: 'rollout_paused',
          },
        });
        return;
      }
      if (!(await allowedToDeliver(tx, job, approval, app, now))) {
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: { state: 'CANCELLED', error: 'not_eligible' },
        });
        return;
      }
      let message: Message;
      try {
        message = decrypt(job.payload);
      } catch {
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: { state: 'UNCERTAIN', error: 'payload_unavailable' },
        });
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: {
            needsManualFollowUp: true,
            autoRemindersStopped: true,
            stopReason: 'manual',
            nextAutoReminderAt: null,
          },
        });
        return;
      }
      let accepted = false,
        retryable = false;
      try {
        const pendingUrl = `${freeTierPublicAppOrigin()}/app/free-tier/pending`;
        let html: string;
        if (job.kind === 'admin_approval' || job.kind === 'admin_reminder') {
          const pass1Html = await isFeatureFlagEnabled(
            FREE_TIER_FLAG,
            app.organizationId
          );
          html = await htmlForStoredAdminApprovalEmail({
            subject: message.subject,
            text: message.text,
            html: message.html,
            teacherName: app.name,
            teacherEmail: app.email,
            schoolName: app.schoolName,
            pass1: pass1Html,
          });
        } else if (
          job.kind === 'teacher_followup' &&
          isOnboardingV2CopyVersion(app.releaseEmailCopyVersion)
        ) {
          html = (
            await buildTeacherStillWaitingDesignedEmail({
              teacherName: app.name,
              adminName: approval.adminName,
              exploreUrl: pendingUrl,
              changeAdminUrl: pendingUrl,
            })
          ).html;
        } else if (
          job.kind === 'forward_notice' &&
          isOnboardingV2CopyVersion(app.releaseEmailCopyVersion)
        ) {
          html = (
            await buildTeacherForwardedDesignedEmail({
              teacherName: app.name,
              adminName: approval.adminName,
              adminEmail: approval.adminEmail,
              manualReview: app.status === 'MANUAL_REVIEW',
              pendingUrl,
            })
          ).html;
        } else if (job.kind === 'teacher_deny' && message.html) {
          html = message.html;
        } else {
          html = plainTextEmailToHtml(message.text);
        }
        const result = await sendEmail({
          to: message.to,
          subject: message.subject,
          text: message.text,
          html,
          singleAttempt: true,
        });
        providerMessageId = providerMessageIdFromSendResult(result);
        accepted = result.status === 'success';
        if (result.status === 'error') {
          const code = result.error.statusCode;
          retryable = code >= 400 && code < 500 && code !== 408;
          providerClientRejected = retryable;
        }
      } catch {
        /* network/provider ambiguity must never be retried automatically */
      }
      if (!accepted) {
        const retry = retryable && job.attempts < 5;
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: {
            state: retry ? 'QUEUED' : 'UNCERTAIN',
            availableAt: new Date(+now + HOUR_MS),
            error: retry ? 'provider_rejected' : 'delivery_uncertain',
          },
        });
        await tx.freeTierEmailLog.create({
          data: {
            applicationId: app.id,
            kind:
              job.kind === 'admin_reminder'
                ? 'admin_approval_reminder'
                : job.kind,
            toEmail: message.to,
            success: false,
            error: retry ? 'provider_rejected' : 'delivery_uncertain',
            payload: {
              deliveryId: id,
              approvalId: approval.id,
              source: job.source,
            },
          },
        });
        if (!retry) {
          await tx.freeTierAdminApproval.update({
            where: { id: approval.id },
            data: {
              needsManualFollowUp: true,
              autoRemindersStopped: true,
              stopReason: 'manual',
              nextAutoReminderAt: null,
            },
          });
          if (
            providerClientRejected &&
            (job.kind === 'admin_approval' || job.kind === 'admin_reminder')
          ) {
            undeliverableNotice = {
              applicationId: app.id,
              approvalId: approval.id,
              reason: 'failed',
            };
          }
        }
        return;
      }
      await tx.freeTierApprovalDelivery.update({
        where: { id },
        data: { state: 'SENT', sentAt: now, error: null },
      });
      await tx.freeTierEmailLog.create({
        data: {
          applicationId: app.id,
          createdAt: now,
          kind:
            job.kind === 'admin_reminder'
              ? 'admin_approval_reminder'
              : job.kind,
          toEmail: message.to,
          success: true,
          payload: sanitizeFreeTierEmailLogPayload({
            deliveryId: id,
            approvalId: approval.id,
            ...(job.source != null ? { source: job.source } : {}),
            ...(providerMessageId ? { providerMessageId } : {}),
            ...adminApprovalUrlsFromEmailBody(message.text),
          }),
        },
      });
      if (message.approveLinkId) {
        await invalidateOpenAdminApprovalLinks(tx, app.id, {
          exceptLinkIds: [
            message.approveLinkId,
            message.declineLinkId!,
            ...(await otherPendingApproveLinkIds(tx, app.id, approval.id)),
          ],
        });
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: { signedLinkId: message.approveLinkId },
        });
      }
      if (job.kind === 'admin_approval')
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: {
            firstSentAt: now,
            nextAutoReminderAt: new Date(+now + WEEK_MS),
            nextTeacherFollowUpAt: new Date(+now + WEEK_MS),
          },
        });
      if (job.kind === 'admin_reminder') {
        const count = approval.reminderCount + 1;
        // No catch-up bursts after outages. Manual sends retain the current slot.
        const anchor = +(approval.firstSentAt ?? now);
        const next =
          job.source === 'manual'
            ? approval.nextAutoReminderAt
            : new Date(
                anchor + (Math.floor((+now - anchor) / WEEK_MS) + 1) * WEEK_MS
              );
        await tx.freeTierApprovalDelivery.update({
          where: { id },
          data: {
            acceptedReminderCount: count,
            acceptedNextAutoReminderAt: !canSendApprovalReminder(count)
              ? null
              : next,
          },
        });
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: {
            reminderCount: count,
            lastReminderAt: now,
            lastReminderSource: job.source,
            nextAutoReminderAt: !canSendApprovalReminder(count) ? null : next,
            autoRemindersStopped: !canSendApprovalReminder(count),
            needsManualFollowUp: !canSendApprovalReminder(count),
            stopReason: !canSendApprovalReminder(count) ? 'max_reached' : null,
          },
        });
      }
      if (job.kind === 'teacher_followup')
        await tx.freeTierAdminApproval.update({
          where: { id: approval.id },
          data: {
            teacherFollowUpCount: { increment: 1 },
            lastTeacherFollowUpAt: now,
            nextTeacherFollowUpAt: new Date(+now + WEEK_MS),
          },
        });
    },
    { timeout: 30000 }
  );
  if (undeliverableNotice) {
    await recordAdminApprovalUndeliverable(undeliverableNotice).catch(() => {
      console.error({ event: 'admin_approval_undeliverable_notice_failed' });
    });
  }
}

/** Send approval jobs whose availableAt has passed. Safe to run more than once. */
export async function deliverQueuedApprovalJobs(now = new Date()) {
  const rollout = await resolvedFreeTierRollout(prisma);
  if (rollout.mode === 'off') return;
  const scope =
    rollout.mode === 'targeted'
      ? { organizationId: { in: rollout.orgIds } }
      : {};
  let jobCursor: string | undefined;
  while (true) {
    const jobs = await prisma.freeTierApprovalDelivery.findMany({
      where: {
        state: 'QUEUED',
        availableAt: { lte: now },
        approval: { application: scope },
      },
      orderBy: { id: 'asc' },
      take: 100,
      ...(jobCursor ? { cursor: { id: jobCursor }, skip: 1 } : {}),
      select: { id: true },
    });
    for (const job of jobs) await deliverJob(job.id, now);
    if (jobs.length < 100) break;
    jobCursor = jobs.at(-1)!.id;
  }
}

/** Bounded durable work; multiple app instances may safely run this drain. */
export async function runApprovalJobs(now = new Date()) {
  // No writes, scheduling, or delivery when the rollout is globally off.
  const rollout = await resolvedFreeTierRollout(prisma);
  if (rollout.mode === 'off') return;
  const scope =
    rollout.mode === 'targeted'
      ? { organizationId: { in: rollout.orgIds } }
      : {};
  // Keyset pagination visits every request and queued job without loading the
  // whole population or starving later rows behind paused entries.
  let applicationCursor: string | undefined;
  while (true) {
    const applications = await prisma.freeTierApplication.findMany({
      where: {
        ...scope,
        OR: [
          { status: { in: ['SENT', 'MANUAL_REVIEW'] } },
          {
            status: { in: ['APPROVED', 'REJECTED', 'EXPIRED'] },
            adminApprovals: {
              some: {
                status: 'PENDING',
                OR: [
                  { nextAutoReminderAt: { not: null } },
                  { nextTeacherFollowUpAt: { not: null } },
                ],
              },
            },
          },
        ],
      },
      orderBy: { id: 'asc' },
      take: 100,
      ...(applicationCursor
        ? { cursor: { id: applicationCursor }, skip: 1 }
        : {}),
      select: { id: true },
    });
    for (const app of applications) await scheduleApplication(app.id, now);
    if (applications.length < 100) break;
    applicationCursor = applications.at(-1)!.id;
  }
  await deliverQueuedApprovalJobs(now);
  const abandoned = await prisma.freeTierApprovalDelivery.findMany({
    where: {
      state: 'DELIVERING',
      approval: { application: scope },
      attemptedAt: { lt: new Date(+now - 600000) },
    },
    take: 100,
    include: { approval: true },
  });
  for (const job of abandoned)
    await prisma.$transaction(async (tx) => {
      await lockApprovalApplication(tx, job.approval.applicationId);
      const changed = await tx.freeTierApprovalDelivery.updateMany({
        where: { id: job.id, state: 'DELIVERING' },
        data: { state: 'UNCERTAIN', error: 'interrupted_delivery' },
      });
      if (changed.count)
        await tx.freeTierAdminApproval.update({
          where: { id: job.approvalId },
          data: {
            needsManualFollowUp: true,
            autoRemindersStopped: true,
            stopReason: 'manual',
            nextAutoReminderAt: null,
          },
        });
    });
}

/** Integration tests: read/write encrypted outbox payloads without sending. */
export function sealApprovalDeliveryPayloadForTests(message: Message) {
  return encrypt(message);
}
export function openApprovalDeliveryPayloadForTests(value: string): Message {
  return decrypt(value);
}
