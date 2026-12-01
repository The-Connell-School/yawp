import type { EmailLogStatus, Prisma } from '@app/prisma';
import { prisma } from './db.server';
import { providerMessageIdFromSendResult } from './email-provider-message-id';
import { safeErrorTextForLog } from './server-error-request-context.server';

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const STUCK_TRIGGERED_MS = 10 * 60 * 1000;

export type EmailAuditContext = {
  kind?: string;
  dedupeKey?: string;
  userId?: string;
  organizationId?: string;
  triggerSource?: string;
};

export type EmailAuditPayload = {
  from: string;
  to: string;
  bcc?: string[];
  subject: string;
  html: string;
  text: string;
};

function inferTriggerSource(): string | null {
  const stack = new Error().stack?.split('\n') ?? [];
  for (const line of stack) {
    if (
      line.includes('email.server') ||
      line.includes('email-audit') ||
      line.includes('node:internal') ||
      line.includes('node:async')
    ) {
      continue;
    }
    const match = /at (?:async )?(.+?)(?: \(|$)/.exec(line);
    if (match?.[1]) return match[1].slice(0, 240);
  }
  return null;
}

function reportAuditWriteFailure(error: unknown, phase: string) {
  const message = safeErrorTextForLog(error);
  // eslint-disable-next-line no-console
  console.error('email_audit_log_write_failed', { phase, error: message });
}

export async function createTriggeredEmailLog(
  email: EmailAuditPayload,
  ctx?: EmailAuditContext
): Promise<string | null> {
  try {
    const row = await prisma.emailLog.create({
      data: {
        kind: ctx?.kind ?? null,
        to: email.to,
        bcc: email.bcc ?? [],
        from: email.from,
        subject: email.subject,
        renderedHtml: email.html,
        renderedText: email.text,
        userId: ctx?.userId ?? null,
        organizationId: ctx?.organizationId ?? null,
        dedupeKey: ctx?.dedupeKey ?? null,
        triggerSource: ctx?.triggerSource ?? inferTriggerSource(),
        status: 'triggered',
      },
      select: { id: true },
    });
    return row.id;
  } catch (error) {
    reportAuditWriteFailure(error, 'triggered');
    return null;
  }
}

export async function markEmailLogProviderAccepted(args: {
  logId: string | null;
  result: { status: string; data?: unknown; error?: unknown };
}) {
  if (!args.logId) return;
  const providerMessageId = providerMessageIdFromSendResult(args.result);
  const rawId = rawSendResultId(args.result);
  const now = new Date();
  try {
    if (args.result.status === 'success') {
      await prisma.emailLog.update({
        where: { id: args.logId },
        data: {
          status: 'provider_accepted',
          providerMessageId,
          acceptedAt: now,
          lastEventAt: now,
          // Keep the raw id even for local/preview capture stand-ins
          // ("preview-captured", "mocked") so the log shows it was not a real send.
          providerResponse: rawId
            ? ({ id: rawId } satisfies Prisma.InputJsonValue)
            : undefined,
        },
      });
      return;
    }
    const err =
      args.result.error && typeof args.result.error === 'object'
        ? (args.result.error as { message?: string }).message
        : undefined;
    await prisma.emailLog.update({
      where: { id: args.logId },
      data: {
        status: 'failed',
        providerError: safeErrorTextForLog(err ?? 'email_send_failed'),
        failedAt: now,
        lastEventAt: now,
        providerResponse: (args.result.error ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      },
    });
  } catch (error) {
    reportAuditWriteFailure(error, 'provider_result');
  }
}

function rawSendResultId(result: { status: string; data?: unknown }): string | null {
  if (result.status !== 'success' || !result.data || typeof result.data !== 'object') {
    return null;
  }
  const data = result.data as { id?: unknown; data?: { id?: unknown } };
  const nested = data.data && typeof data.data === 'object' ? data.data.id : undefined;
  const id = typeof data.id === 'string' ? data.id : nested;
  return typeof id === 'string' && id ? id.slice(0, 200) : null;
}

export async function applyEmailLogDeliveryEvent(args: {
  providerMessageId: string;
  status: EmailLogStatus;
  at?: Date;
}) {
  const at = args.at ?? new Date();
  const data: Prisma.EmailLogUpdateManyMutationInput = {
    status: args.status,
    lastEventAt: at,
  };
  if (args.status === 'delivered') data.deliveredAt = at;
  if (args.status === 'bounced') data.bouncedAt = at;
  if (args.status === 'complained') data.complainedAt = at;
  if (args.status === 'failed') data.failedAt = at;
  if (args.status === 'suppressed') data.failedAt = at;
  try {
    await prisma.emailLog.updateMany({
      where: { providerMessageId: args.providerMessageId },
      data,
    });
  } catch (error) {
    reportAuditWriteFailure(error, 'delivery_event');
  }
}

const STATUS_TERMINAL: EmailLogStatus[] = [
  'delivered',
  'bounced',
  'complained',
  'suppressed',
  'failed',
];

export function resendLastEventToStatus(
  lastEvent: string | undefined | null
): EmailLogStatus | null {
  switch (lastEvent) {
    case 'delivered':
      return 'delivered';
    case 'bounced':
      return 'bounced';
    case 'complained':
      return 'complained';
    case 'failed':
      return 'failed';
    case 'sent':
      return 'provider_accepted';
    default:
      return null;
  }
}

export async function reconcileEmailLogFromResend(
  logId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ updated: boolean; status?: EmailLogStatus }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { updated: false };
  const provider = process.env.EMAIL_PROVIDER?.toLowerCase();
  // Only Resend exposes a per-message status API; SES truth arrives via SNS.
  if (provider === 'ses' || provider === 'aws-ses') return { updated: false };
  const row = await prisma.emailLog.findUnique({
    where: { id: logId },
    select: { providerMessageId: true, status: true },
  });
  if (!row?.providerMessageId) return { updated: false };
  if (STATUS_TERMINAL.includes(row.status)) return { updated: false };
  let response: Response;
  try {
    response = await fetchImpl(
      `https://api.resend.com/emails/${encodeURIComponent(row.providerMessageId)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(RECONCILE_FETCH_TIMEOUT_MS),
      }
    );
  } catch {
    return { updated: false };
  }
  if (!response.ok) return { updated: false };
  let body: { last_event?: string };
  try {
    body = (await response.json()) as typeof body;
  } catch {
    return { updated: false };
  }
  const next = resendLastEventToStatus(body.last_event);
  if (!next || next === row.status) return { updated: false, status: row.status };
  const now = new Date();
  try {
  await prisma.emailLog.update({
    where: { id: logId },
    data: {
      status: next,
      lastEventAt: now,
      ...(next === 'delivered' ? { deliveredAt: now } : {}),
      ...(next === 'bounced' ? { bouncedAt: now } : {}),
      ...(next === 'complained' ? { complainedAt: now } : {}),
      ...(next === 'failed' ? { failedAt: now } : {}),
      providerResponse: body as Prisma.InputJsonValue,
    },
  });
  } catch (error) {
    reportAuditWriteFailure(error, 'reconcile');
    return { updated: false };
  }
  return { updated: true, status: next };
}

const RECONCILE_FETCH_TIMEOUT_MS = 5000;
const RECONCILE_MIN_INTERVAL_MS = 60 * 1000;
// Resend's default API limit is 2 req/s; stay well under it.
const RECONCILE_REQUEST_GAP_MS = 600;
let lastReconcileStartedAt = 0;

export async function reconcileRecentEmailLogs(args?: {
  limit?: number;
  fetchImpl?: typeof fetch;
  now?: number;
  gapMs?: number;
}) {
  const startedAt = args?.now ?? Date.now();
  if (startedAt - lastReconcileStartedAt < RECONCILE_MIN_INTERVAL_MS) {
    return { scanned: 0, updated: 0, throttled: true as const };
  }
  lastReconcileStartedAt = startedAt;
  const limit = Math.min(args?.limit ?? 20, 20);
  const gapMs = args?.gapMs ?? RECONCILE_REQUEST_GAP_MS;
  try {
  const rows = await prisma.emailLog.findMany({
    where: {
      providerMessageId: { not: null },
      status: { in: ['triggered', 'provider_accepted', 'failed'] },
      createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: { id: true },
  });
  let updated = 0;
  for (const [index, row] of rows.entries()) {
    if (index > 0 && gapMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, gapMs));
    }
    const result = await reconcileEmailLogFromResend(row.id, args?.fetchImpl);
    if (result.updated) updated += 1;
  }
  return { scanned: rows.length, updated };
  } catch (error) {
    reportAuditWriteFailure(error, 'reconcile');
    return { scanned: 0, updated: 0 };
  }
}

export type EmailLogDuplicateFlags = Map<string, number>;

export async function duplicateCountsForLogs(
  logs: Array<{ id: string; kind: string | null; to: string; dedupeKey: string | null; createdAt: Date }>
): Promise<EmailLogDuplicateFlags> {
  const flags = new Map<string, number>();
  if (!logs.length) return flags;
  const windowStart = new Date(
    Math.min(...logs.map((l) => l.createdAt.getTime())) - DUPLICATE_WINDOW_MS
  );
  const recipients = [...new Set(logs.map((l) => l.to))];
  const kinds = [...new Set(logs.map((l) => l.kind).filter(Boolean))] as string[];
  const peers = await prisma.emailLog.findMany({
    where: {
      createdAt: { gte: windowStart },
      OR: [
        { to: { in: recipients }, kind: { in: kinds } },
        {
          dedupeKey: {
            in: logs.map((l) => l.dedupeKey).filter(Boolean) as string[],
          },
        },
      ],
    },
    select: { id: true, kind: true, to: true, dedupeKey: true, createdAt: true, status: true },
  });
  const failedIds = new Set(peers.filter((p) => p.status === 'failed').map((p) => p.id));
  for (const log of logs) {
    if (failedIds.has(log.id)) continue;
    const count = peers.filter((p) => {
      if (p.status === 'failed') return false;
      if (log.dedupeKey && p.dedupeKey === log.dedupeKey) return true;
      if (p.to === log.to && p.kind === log.kind) {
        const delta = Math.abs(p.createdAt.getTime() - log.createdAt.getTime());
        return delta <= DUPLICATE_WINDOW_MS;
      }
      return false;
    }).length;
    if (count > 1) flags.set(log.id, count);
  }
  return flags;
}

export async function emailLogSummaryCounts(now = new Date()) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const stuckBefore = new Date(now.getTime() - STUCK_TRIGGERED_MS);

  const [last24h, last7d, stuckTriggered, recentForDupes] = await Promise.all([
    prisma.emailLog.groupBy({
      by: ['status'],
      where: { createdAt: { gte: dayAgo } },
      _count: { _all: true },
    }),
    prisma.emailLog.groupBy({
      by: ['status'],
      where: { createdAt: { gte: weekAgo } },
      _count: { _all: true },
    }),
    prisma.emailLog.count({
      where: { status: 'triggered', createdAt: { lt: stuckBefore } },
    }),
    prisma.emailLog.findMany({
      where: { createdAt: { gte: dayAgo } },
      select: { id: true, kind: true, to: true, dedupeKey: true, createdAt: true },
    }),
  ]);

  const duplicateFlags = await duplicateCountsForLogs(recentForDupes);
  let duplicates = 0;
  for (const count of duplicateFlags.values()) {
    if (count > 1) duplicates += 1;
  }

  return {
    last24h: Object.fromEntries(
      last24h.map((r) => [r.status, r._count._all])
    ) as Record<string, number>,
    last7d: Object.fromEntries(
      last7d.map((r) => [r.status, r._count._all])
    ) as Record<string, number>,
    stuckTriggered,
    duplicates,
  };
}

export function resetReconcileThrottleForTests() {
  lastReconcileStartedAt = 0;
}

export { DUPLICATE_WINDOW_MS, STUCK_TRIGGERED_MS };