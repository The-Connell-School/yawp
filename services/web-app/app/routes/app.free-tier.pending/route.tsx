import {
  redirect,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
  useRevalidator,
  Link,
} from 'react-router';
import { useEffect, useState } from 'react';
import { LOCKED_PREVIEW_PATH } from '~/domain/free-tier/locked-preview';
import { userHasPendingFreeTierTeachingLock } from '~/domain/free-tier/locked-preview.server';
import { isClassPreparationEnabled } from '~/domain/free-tier/class-preparation.server';
import { needsClassPreparation } from '~/domain/free-tier/class-preparation';
import {
  getApprovalWaitingDetails,
  isApprovalV2Enabled,
  forwardApprovalRequest,
} from '~/domain/free-tier/approval-v2.server';
import { loadTeacherDeniedSurface } from '~/domain/free-tier/approval-deny.server';
import {
  teacherAllRequestsUsedBody,
  teacherDeniedStatusBody,
  teacherDeniedStatusTitle,
} from '~/domain/free-tier/admin-deny-copy';
import {
  ADMIN_EMAIL_FAILED_STOP,
  isAdminEmailUndeliverableStop,
  teacherPendingUndeliverableBody,
} from '~/domain/free-tier/admin-approval-undeliverable-copy';
import { approvalSentDate } from '~/domain/free-tier/approval-waiting';
import { teacherPendingForwardError } from '~/domain/free-tier/admin-approval-copy';
import {
  ApprovalForwardForm,
  approvalForwardError,
} from '../free-tier/ApprovalForwardForm';
import { PendingForwardDisclosure } from '../free-tier/PendingForwardDisclosure';
import { PendingForwardSuccessBanner } from '../free-tier/PendingForwardSuccessBanner';
import { Clock, Info } from 'lucide-react';
import { requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { RATE_LIMITS } from '~/config/rate-limits';
import { enforceUnauthByIpAndTarget } from '~/utils/rate-limit.server';
import { resendFreeTierAdminApprovalReminder } from '~/domain/free-tier/approval-flow.server';
import {
  FreeTierAuthCard,
  FreeTierButton,
  FreeTierSignOut,
  FreeTierProgress,
} from '../free-tier/FreeTierAuthCard';
import { freeTierConfigErrorMessage } from '~/domain/free-tier/free-tier-config.server';
import { requireFreeTierEnabled } from '~/utils/free-tier/free-tier-feature-gate.server';
import { Button } from '~/components/ui/button';
import { yawpE2eForwardShouldFail } from '~/domain/free-tier/e2e-stub.server';

export const MANUAL_REVIEW_PENDING_COPY =
  'Yawp! will review your request and email you when it is ready.';

const FORWARD_ERROR_REASONS = new Set([
  'validation',
  'same_as_teacher',
  'same_administrator',
  'chain_cap',
  'email_failed',
  'superseded',
  'rate_limited',
  'unavailable',
  'correction_cap',
  'bounced_address',
]);

/** Drop `ask` after the dialog it opened is done, so a reload doesn't reopen it. */
function clearAskParam() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('ask')) return;
  url.searchParams.delete('ask');
  window.history.replaceState(window.history.state, '', url);
}

type PendingActionData = Awaited<ReturnType<typeof action>>;

function pendingForwardAlertMessage(
  reason: string,
  ctx: { schoolName: string; adminName?: string }
) {
  switch (reason) {
    case 'same_as_teacher':
    case 'same_administrator':
    case 'chain_cap':
    case 'email_failed':
    case 'bounced_address':
    case 'correction_cap':
      return teacherPendingForwardError({
        reason,
        schoolName: ctx.schoolName,
        adminName: ctx.adminName,
      });
    default:
      return approvalForwardError(reason, {
        pass1: false,
        schoolName: ctx.schoolName,
        adminName: ctx.adminName,
      });
  }
}

function isForwardActionError(
  data: PendingActionData | undefined
): data is { ok: false; reason: string } {
  return Boolean(
    data &&
      !data.ok &&
      'reason' in data &&
      typeof data.reason === 'string' &&
      FORWARD_ERROR_REASONS.has(data.reason)
  );
}

function PendingCardFooter() {
  return (
    <div className="flex flex-col items-center gap-1">
      <FreeTierSignOut />
    </div>
  );
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireFreeTierEnabled();
  const userId = await requireUserId(request);
  const app = await prisma.freeTierApplication.findFirst({
    where: { userId },
    select: {
      id: true,
      userId: true,
      organizationId: true,
      status: true,
      schoolName: true,
      email: true,
      name: true,
      adminRedirectCount: true,
      adminApprovals: {
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { adminName: true, adminEmail: true },
      },
    },
  });
  const pending = app?.adminApprovals[0];
  const lastFailedEmail = app
    ? await prisma.freeTierEmailLog.findFirst({
        where: {
          applicationId: app.id,
          kind: 'admin_approval',
          success: false,
        },
        orderBy: { createdAt: 'desc' },
        select: { error: true },
      })
    : null;
  const teacherDenied = app
    ? await loadTeacherDeniedSurface({ applicationId: app.id })
    : null;
  const askOpen =
    new URL(request.url).searchParams.get('ask') === '1' ||
    new URL(request.url).searchParams.get('ask') === 'true';
  const additionalSentAdmin = new URL(request.url).searchParams.get('sentAdmin');
  return {
    app,
    pending,
    lastFailedEmail,
    showExploreClassroom: await userHasPendingFreeTierTeachingLock(userId),
    approvalV2: app ? await getApprovalWaitingDetails(app) : null,
    teacherDenied,
    askOpen,
    additionalSentAdmin: additionalSentAdmin?.trim() || null,
  };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireFreeTierEnabled();
  const userId = await requireUserId(request);
  const preparing = await prisma.freeTierApplication.findFirst({
    where: { userId, status: 'ACCOUNT_CREATED' },
    select: {
      status: true,
      organizationId: true,
      starterClassName: true,
      starterClassGrade: true,
    },
  });
  if (
    preparing &&
    needsClassPreparation(
      preparing,
      await isClassPreparationEnabled(userId, preparing.organizationId)
    )
  ) {
    return redirect('/app/free-tier/onboarding');
  }
  const form = await request.formData();
  const intent = String(form.get('intent'));
  const app = await prisma.freeTierApplication.findFirst({
    where: { userId, status: { in: ['SENT', 'MANUAL_REVIEW'] } },
    select: { id: true, userId: true, organizationId: true, status: true },
  });
  const deniedSurface = app
    ? await loadTeacherDeniedSurface({ applicationId: app.id })
    : null;
  if (app && intent === 'forward' && (await isApprovalV2Enabled(app))) {
    const approvalId = String(form.get('approvalId') ?? '');
    const currentApprovalId =
      approvalId ||
      deniedSurface?.denied.id ||
      (
        await prisma.freeTierAdminApproval.findFirst({
          where: { applicationId: app.id, status: 'PENDING' },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        })
      )?.id ||
      '';
    const gate = await enforceUnauthByIpAndTarget({
      request,
      route: '/app/free-tier/pending:forward',
      targetKey: app.id,
      perIpPerMinute: 3,
      perIpPerHour: 10,
      perTargetPerHour: 10,
    });
    if (!gate.allowed) return { ok: false as const, reason: 'rate_limited' };
    if (yawpE2eForwardShouldFail(request)) {
      return { ok: false as const, reason: 'unavailable' };
    }
    try {
      return await forwardApprovalRequest({
        applicationId: app.id,
        userId,
        currentApprovalId,
        newAdminName: String(form.get('adminName') ?? ''),
        newAdminEmail: String(form.get('adminEmail') ?? ''),
        newAdminRole: String(form.get('adminRole') ?? ''),
        request,
        keepPreviousPending: true,
      });
    } catch {
      return { ok: false as const, reason: 'unavailable' };
    }
  }
  if (!app || app.status !== 'SENT' || intent !== 'resend')
    return { ok: false as const, reason: 'not_allowed' as const };

  const gate = await enforceUnauthByIpAndTarget({
    request,
    route: '/app/free-tier/pending:resend',
    targetKey: app.id,
    perIpPerMinute: 3,
    perIpPerHour: 10,
    perTargetPerHour: RATE_LIMITS.unauth.freeTierWaitlist.perEmailPerHour,
  });
  if (!gate.allowed) return { ok: false as const, rateLimited: true as const };

  try {
    return await resendFreeTierAdminApprovalReminder({
      applicationId: app.id,
      request,
    });
  } catch (error) {
    return {
      ok: false as const,
      reason: 'config' as const,
      message: freeTierConfigErrorMessage(error),
    };
  }
}

function LockedPreviewExploreButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <FreeTierButton
      asChild
      data-testid="locked-preview-explore"
      className={disabled ? 'pointer-events-none opacity-50' : undefined}
      aria-disabled={disabled ? true : undefined}
    >
      <Link
        to={LOCKED_PREVIEW_PATH}
        reloadDocument
        tabIndex={disabled ? -1 : undefined}
        aria-disabled={disabled ? true : undefined}
        onClick={
          disabled
            ? (event) => {
                event.preventDefault();
              }
            : undefined
        }
      >
        Explore my classroom
      </Link>
    </FreeTierButton>
  );
}

function TeacherAskAnotherForm({
  approvalId,
  busy,
  hint,
  open,
}: {
  approvalId: string;
  busy: boolean;
  hint: string;
  open: boolean;
}) {
  if (!open) return null;
  return (
    <div className="flex w-full flex-col gap-3 text-left" data-testid="teacher-ask-another-form">
      <p className="text-xs text-muted-foreground">{hint}</p>
      <ApprovalForwardForm approvalId={approvalId} busy={busy} />
    </div>
  );
}

export default function FreeTierPendingRoute() {
  const {
    app,
    pending,
    lastFailedEmail,
    showExploreClassroom,
    approvalV2,
    teacherDenied,
    askOpen,
    additionalSentAdmin,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const forwardFetcher = useFetcher<typeof action>();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const resending =
    navigation.state === 'submitting' &&
    navigation.formData?.get('intent') !== 'forward';
  const forwardActionData = forwardFetcher.data;
  const adminName = pending?.adminName ?? 'your administrator';
  const adminEmailUndeliverable = isAdminEmailUndeliverableStop(
    approvalV2?.approval?.stopReason
  );
  // Same condition that renders the change-administrator dialog below.
  const canChangeAdmin =
    app?.status === 'SENT' && Boolean(approvalV2?.approval);
  const [askAnotherOpen, setAskAnotherOpen] = useState(askOpen);
  // ask=1 comes from the bounce email; the deny email and the forward form's
  // own post also carry it, so only auto-open while the email didn't go through.
  const autoOpenForward = askOpen && canChangeAdmin && adminEmailUndeliverable;
  const [forwardOpen, setForwardOpen] = useState(autoOpenForward);
  const forwarding = forwardFetcher.state !== 'idle';
  const changeForwardOpen = (open: boolean) => {
    setForwardOpen(open);
    if (!open) clearAskParam();
  };

  useEffect(() => {
    if (askOpen) setAskAnotherOpen(true);
  }, [askOpen]);

  useEffect(() => {
    if (autoOpenForward) setForwardOpen(true);
  }, [autoOpenForward]);

  useEffect(() => {
    if (isForwardActionError(forwardActionData)) setForwardOpen(true);
  }, [forwardActionData]);

  useEffect(() => {
    if (forwardActionData?.ok && 'queued' in forwardActionData) {
      setForwardOpen(false);
      clearAskParam();
      revalidator.revalidate();
    }
  }, [forwardActionData, revalidator]);

  if (teacherDenied && approvalV2?.enabled) {
    const { denied, chainCapReached, askAnotherHint: hint } = teacherDenied;
    return (
      <FreeTierAuthCard
        title={teacherDeniedStatusTitle()}
        icon={<Info className="h-5 w-5" aria-hidden />}
        footer={
          <div className="flex flex-col items-center gap-1">
            {showExploreClassroom ? (
              <Button
                type="button"
                variant="link"
                asChild
                className="h-auto p-0 text-sm underline"
              >
                <Link to={LOCKED_PREVIEW_PATH} reloadDocument>
                  Explore my classroom
                </Link>
              </Button>
            ) : null}
            <FreeTierSignOut />
          </div>
        }
      >
        <p className="text-sm text-muted-foreground">
          {teacherDeniedStatusBody(denied.adminName, app?.schoolName ?? 'your school')}
        </p>
        {chainCapReached ? (
          <>
            <p className="text-sm text-muted-foreground">
              {teacherAllRequestsUsedBody()}
            </p>
            <FreeTierButton asChild>
              <a href="mailto:support@yawp.school">Email support</a>
            </FreeTierButton>
          </>
        ) : (
          <>
            {!askAnotherOpen ? (
              <FreeTierButton type="button" onClick={() => setAskAnotherOpen(true)}>
                Ask another administrator
              </FreeTierButton>
            ) : null}
            <TeacherAskAnotherForm
              approvalId={denied.id}
              busy={resending}
              hint={hint}
              open={askAnotherOpen}
            />
            <FreeTierButton asChild variant="outline">
              <a href="mailto:support@yawp.school">Email support</a>
            </FreeTierButton>
          </>
        )}
        {actionData?.ok && 'queued' in actionData ? (
          <p role="status" className="text-sm text-muted-foreground">
            Request sent to {actionData.adminName}!
          </p>
        ) : null}
        {isForwardActionError(actionData) ? (
          <p role="alert" className="text-sm text-destructive">
            {pendingForwardAlertMessage(actionData.reason, {
              schoolName: app?.schoolName ?? 'your school',
              adminName: denied?.adminName,
            })}
          </p>
        ) : null}
      </FreeTierAuthCard>
    );
  }

  if (approvalV2) {
    const current = approvalV2.approval;
    const terminal =
      app?.status === 'APPROVED' ||
      app?.status === 'REJECTED' ||
      app?.status === 'EXPIRED';
    const title =
      app?.status === 'APPROVED'
        ? 'Your classroom is approved'
        : app?.status === 'REJECTED'
          ? 'Request not approved'
          : app?.status === 'EXPIRED'
            ? 'Your invite expired'
            : app?.status === 'MANUAL_REVIEW'
              ? "We're reviewing your request"
              : app?.status === 'SENT' && current
                ? `Awaiting approval from ${current.adminName}`
                : 'Waiting for your administrator';
    return (
      <FreeTierAuthCard
        title={title}
        icon={<Clock />}
        footer={<PendingCardFooter />}
      >
        {terminal ? (
          <>
            <p className="text-sm text-muted-foreground">
              {app.status === 'APPROVED'
                ? "You're all set to start teaching with Yawp!"
                : 'Questions? Email support@yawp.school.'}
            </p>
            {app.status === 'APPROVED' ? (
              <FreeTierButton asChild>
                <Link to="/app">Start teaching</Link>
              </FreeTierButton>
            ) : null}
          </>
        ) : (
          <>
            {forwardActionData?.ok &&
            'queued' in forwardActionData &&
            forwardActionData.adminName ? (
              <PendingForwardSuccessBanner
                adminName={forwardActionData.adminName}
              />
            ) : actionData?.ok && 'queued' in actionData && actionData.adminName ? (
              <PendingForwardSuccessBanner adminName={actionData.adminName} />
            ) : additionalSentAdmin ? (
              <PendingForwardSuccessBanner adminName={additionalSentAdmin} />
            ) : null}
            <p className="text-sm text-muted-foreground">
              {app?.status === 'SENT' && current
                ? approvalV2.firstSentAt
                  ? `Sent to ${current.adminName} on ${approvalSentDate(approvalV2.firstSentAt)}.`
                  : `Your request to ${current.adminName} is queued.`
                : app?.status === 'MANUAL_REVIEW'
                  ? MANUAL_REVIEW_PENDING_COPY
                  : 'We will email you when your request is ready.'}
            </p>
            {adminEmailUndeliverable && current ? (
              <p className="text-sm text-destructive" role="alert">
                {teacherPendingUndeliverableBody(current.adminName)}
              </p>
            ) : null}
            {adminEmailUndeliverable && current && canChangeAdmin ? (
              <FreeTierButton
                type="button"
                data-testid="pending-undeliverable-update"
                onClick={() => setForwardOpen(true)}
              >
                Update administrator email
              </FreeTierButton>
            ) : null}
            {app?.status === 'SENT' && current && !adminEmailUndeliverable ? (
              <p className="text-sm text-muted-foreground">
                You’re almost there! It may be a good idea to give{' '}
                {current.adminName} a quick heads-up so the email doesn’t get
                buried. We’ll let you know the moment they approve. In the
                meantime, feel free to explore your classroom!
              </p>
            ) : null}
            <FreeTierProgress
              steps={[
                'Account and class created',
                'Request sent',
                app?.status === 'MANUAL_REVIEW'
                  ? 'Yawp! review'
                  : `${current?.adminName ?? 'Your administrator'} approves`,
                'Start teaching',
              ]}
              current={2}
              currentStepAccessory={
                current && app?.status === 'SENT' ? (
                  <PendingForwardDisclosure
                    triggerVariant="timeline"
                    currentAdminName={current.adminName}
                    currentAdminEmail={current.adminEmail}
                    approvalId={current.id}
                    open={forwardOpen}
                    onOpenChange={changeForwardOpen}
                    forwarding={forwarding}
                    initialValues={
                      adminEmailUndeliverable
                        ? {
                            adminRole: current.adminRole ?? '',
                            adminName: current.adminName,
                            adminEmail: current.adminEmail,
                          }
                        : undefined
                    }
                    allowSameEmail={current.stopReason === ADMIN_EMAIL_FAILED_STOP}
                    schoolName={app?.schoolName ?? 'your school'}
                    fetcher={forwardFetcher}
                    serverAlert={
                      isForwardActionError(forwardActionData)
                        ? pendingForwardAlertMessage(forwardActionData.reason, {
                            schoolName: app?.schoolName ?? 'your school',
                            adminName: current.adminName,
                          })
                        : null
                    }
                    forwardRetry={
                      isForwardActionError(forwardActionData) &&
                      (forwardActionData.reason === 'unavailable' ||
                        forwardActionData.reason === 'email_failed')
                    }
                  />
                ) : undefined
              }
            />
            {current && app?.status === 'SENT' && showExploreClassroom ? (
              <LockedPreviewExploreButton />
            ) : null}
            {showExploreClassroom && app?.status === 'MANUAL_REVIEW' ? (
              <LockedPreviewExploreButton />
            ) : null}
          </>
        )}
      </FreeTierAuthCard>
    );
  }

  if (app?.status === 'APPROVED') {
    return (
      <FreeTierAuthCard
        title="Your classroom is approved"
        icon={<Clock />}
        footer={<FreeTierSignOut />}
      >
        <p className="text-sm text-muted-foreground">
          You&apos;re all set to start teaching with Yawp!
        </p>
        <FreeTierButton asChild>
          <Link to="/app">Start teaching</Link>
        </FreeTierButton>
      </FreeTierAuthCard>
    );
  }

  return (
    <FreeTierAuthCard
      title={
        app?.status === 'MANUAL_REVIEW'
          ? "We're reviewing your request"
          : 'Waiting for your administrator'
      }
      icon={<Clock />}
      footer={<FreeTierSignOut />}
    >
      {pending && app?.status === 'SENT' ? (
        <p className="text-sm text-muted-foreground">Sent to {adminName}.</p>
      ) : app?.status === 'MANUAL_REVIEW' ? (
        <p className="text-sm text-muted-foreground">
          {MANUAL_REVIEW_PENDING_COPY}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          We will email you when your request is ready.
        </p>
      )}
      {lastFailedEmail && !pending ? (
        <p className="text-sm text-destructive" role="alert">
          We could not send the approval email. Use onboarding to update the
          administrator and try again, or contact support@yawp.school.
        </p>
      ) : null}
      <FreeTierProgress
        steps={[
          'Account and class created',
          'Request sent',
          app?.status === 'MANUAL_REVIEW'
            ? 'Yawp! review'
            : `${pending?.adminName ?? 'Your administrator'} approves`,
          'Start teaching',
        ]}
        current={2}
      />
      {pending && app?.status === 'SENT' && showExploreClassroom ? (
        <LockedPreviewExploreButton />
      ) : null}
      {showExploreClassroom && app?.status === 'MANUAL_REVIEW' ? (
        <LockedPreviewExploreButton />
      ) : null}
    </FreeTierAuthCard>
  );
}
