import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { loader, action } from './route.server';

const requireSuperAdmin = mock();
const emailLogFindMany = mock(async () => []);
const emailLogFindFirst = mock(async () => null);
const groupBy = mock(async () => []);
const count = mock(async () => 0);

mock.module('~/utils/auth.server', () => ({ requireSuperAdmin }));
mock.module('~/utils/db.server', () => ({
  prisma: {
    emailLog: {
      findMany: emailLogFindMany,
      findFirst: emailLogFindFirst,
      groupBy,
      count,
    },
  },
}));
mock.module('~/utils/email-audit.server', () => ({
  duplicateCountsForLogs: async () => new Map(),
  emailLogSummaryCounts: async () => ({
    last24h: {},
    last7d: {},
    stuckTriggered: 0,
    duplicates: 0,
  }),
  reconcileRecentEmailLogs: async () => ({ scanned: 0, updated: 0 }),
}));

describe('app.admin.email-log loader', () => {
  beforeEach(() => {
    requireSuperAdmin.mockReset();
    requireSuperAdmin.mockResolvedValue({ id: 'super-1' });
    emailLogFindMany.mockReset();
    emailLogFindMany.mockResolvedValue([]);
  });

  test('requires super admin', async () => {
    requireSuperAdmin.mockRejectedValue(new Response(null, { status: 403 }));
    await expect(
      loader({
        request: new Request('https://example.test/app/admin/email-log'),
        params: {},
        context: {},
      } as never)
    ).rejects.toBeInstanceOf(Response);
  });

  test('returns rows for super admin', async () => {
    const createdAt = new Date();
    emailLogFindMany.mockResolvedValue([
      {
        id: 'e1',
        createdAt,
        kind: 'invite',
        to: 't@school.edu',
        subject: 'Join',
        status: 'provider_accepted',
        attempts: 1,
        providerMessageId: 'r1',
        dedupeKey: null,
      },
    ] as never);
    const result = await loader({
      request: new Request('https://example.test/app/admin/email-log'),
      params: {},
      context: {},
    } as never);
    expect(result.data.rows).toHaveLength(1);
    expect(result.data.rows[0].kind).toBe('invite');
  });
});

describe('app.admin.email-log action', () => {
  beforeEach(() => {
    requireSuperAdmin.mockReset();
    requireSuperAdmin.mockResolvedValue({ id: 'super-1' });
  });

  test('rejects non-super-admin', async () => {
    requireSuperAdmin.mockRejectedValue(new Response(null, { status: 403 }));
    await expect(
      action({
        request: new Request('https://example.test/app/admin/email-log', { method: 'POST' }),
        params: {},
        context: {},
      } as never)
    ).rejects.toBeInstanceOf(Response);
  });
});