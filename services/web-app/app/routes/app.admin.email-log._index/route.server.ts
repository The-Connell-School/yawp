import {
  data as dataResponse,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from 'react-router';
import type { EmailLogStatus, Prisma } from '@app/prisma';
import { requireSuperAdmin } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import {
  duplicateCountsForLogs,
  emailLogSummaryCounts,
  reconcileRecentEmailLogs,
} from '~/utils/email-audit.server';

const DEFAULT_LIMIT = 50;

function parseStatus(raw: string | null): EmailLogStatus | undefined {
  if (!raw) return undefined;
  const allowed: EmailLogStatus[] = [
    'triggered',
    'provider_accepted',
    'failed',
    'delivered',
    'bounced',
    'complained',
    'suppressed',
  ];
  return allowed.includes(raw as EmailLogStatus)
    ? (raw as EmailLogStatus)
    : undefined;
}

export async function loader({ request }: LoaderFunctionArgs) {
  await requireSuperAdmin(request);
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind')?.trim() || undefined;
  const status = parseStatus(url.searchParams.get('status'));
  const to = url.searchParams.get('to')?.trim() || undefined;
  const from = url.searchParams.get('from')?.trim();
  const toDate = url.searchParams.get('toDate')?.trim();
  const detailId = url.searchParams.get('detailId')?.trim();

  const createdAt: Prisma.DateTimeFilter = {};
  if (from) {
    const parsed = new Date(from);
    if (!Number.isNaN(parsed.getTime())) createdAt.gte = parsed;
  }
  if (toDate) {
    const parsed = new Date(toDate);
    if (!Number.isNaN(parsed.getTime())) createdAt.lte = parsed;
  }

  const where: Prisma.EmailLogWhereInput = {
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    ...(to ? { to: { contains: to, mode: 'insensitive' } } : {}),
    ...(Object.keys(createdAt).length ? { createdAt } : {}),
  };

  if (url.searchParams.get('reconcile') === '1') {
    await reconcileRecentEmailLogs();
  }

  const [rows, summary, detail] = await Promise.all([
    prisma.emailLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: DEFAULT_LIMIT,
      select: {
        id: true,
        createdAt: true,
        kind: true,
        to: true,
        subject: true,
        status: true,
        attempts: true,
        providerMessageId: true,
        dedupeKey: true,
      },
    }),
    emailLogSummaryCounts(),
    detailId
      ? prisma.emailLog.findFirst({
          where: { id: detailId },
        })
      : Promise.resolve(null),
  ]);

  const duplicateFlags = await duplicateCountsForLogs(
    rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      to: row.to,
      dedupeKey: row.dedupeKey,
      createdAt: row.createdAt,
    }))
  );

  return dataResponse({
    rows: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      duplicateCount: duplicateFlags.get(row.id) ?? 0,
    })),
    summary,
    detail: detail
      ? {
          ...detail,
          createdAt: detail.createdAt.toISOString(),
          updatedAt: detail.updatedAt.toISOString(),
          acceptedAt: detail.acceptedAt?.toISOString() ?? null,
          deliveredAt: detail.deliveredAt?.toISOString() ?? null,
          bouncedAt: detail.bouncedAt?.toISOString() ?? null,
          failedAt: detail.failedAt?.toISOString() ?? null,
          complainedAt: detail.complainedAt?.toISOString() ?? null,
          lastEventAt: detail.lastEventAt?.toISOString() ?? null,
        }
      : null,
    filters: { kind: kind ?? '', status: status ?? '', to: to ?? '', from: from ?? '', toDate: toDate ?? '' },
  });
}

export async function action({ request }: ActionFunctionArgs) {
  await requireSuperAdmin(request);
  const form = await request.formData();
  if (form.get('intent') === 'reconcile') {
    const result = await reconcileRecentEmailLogs();
    return dataResponse({ reconciled: result });
  }
  return dataResponse({ error: 'unknown_intent' }, { status: 400 });
}