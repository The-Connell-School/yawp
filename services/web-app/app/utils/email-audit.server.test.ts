import { beforeEach, describe, expect, mock, test } from 'bun:test';

const prisma = {
  emailLog: {
    create: mock(async () => ({ id: 'log-1' })),
    update: mock(async () => ({})),
    updateMany: mock(async () => ({ count: 1 })),
    findUnique: mock(async () => null),
    findMany: mock(async () => []),
    groupBy: mock(async () => []),
    count: mock(async () => 0),
  },
};

mock.module('./db.server', () => ({ prisma }));

const {
  createTriggeredEmailLog,
  markEmailLogProviderAccepted,
  duplicateCountsForLogs,
  resendLastEventToStatus,
} = await import('./email-audit.server');

describe('createTriggeredEmailLog', () => {
  beforeEach(() => {
    prisma.emailLog.create.mockReset();
    prisma.emailLog.create.mockResolvedValue({ id: 'log-1' });
  });

  test('writes triggered status with rendered content', async () => {
    const id = await createTriggeredEmailLog(
      {
        from: 'noreply@yawp.school',
        to: 'teacher@school.edu',
        subject: 'Hello',
        html: '<p>Hello</p>',
        text: 'Hello',
      },
      { kind: 'welcome' }
    );
    expect(id).toBe('log-1');
    const arg = (prisma.emailLog.create.mock.calls as unknown as Array<
      [{ data: { status: string; renderedHtml: string; kind: string } }]
    >)[0][0];
    expect(arg.data.status).toBe('triggered');
    expect(arg.data.renderedHtml).toBe('<p>Hello</p>');
    expect(arg.data.kind).toBe('welcome');
  });

  test('returns null when write fails', async () => {
    prisma.emailLog.create.mockRejectedValue(new Error('db'));
    const id = await createTriggeredEmailLog({
      from: 'a',
      to: 'b',
      subject: 's',
      html: 'h',
      text: 't',
    });
    expect(id).toBeNull();
  });
});

describe('markEmailLogProviderAccepted', () => {
  beforeEach(() => {
    prisma.emailLog.update.mockReset();
  });

  test('marks provider_accepted on success', async () => {
    await markEmailLogProviderAccepted({
      logId: 'log-1',
      result: { status: 'success', data: { id: 'resend-1' } },
    });
    const arg = (prisma.emailLog.update.mock.calls as unknown as Array<
      [{ data: { status: string; providerMessageId: string } }]
    >)[0][0];
    expect(arg.data.status).toBe('provider_accepted');
    expect(arg.data.providerMessageId).toBe('resend-1');
  });

  test('marks failed on provider error', async () => {
    await markEmailLogProviderAccepted({
      logId: 'log-1',
      result: {
        status: 'error',
        error: { message: 'quota', name: 'Err', statusCode: 429 },
      },
    });
    const arg = (prisma.emailLog.update.mock.calls as unknown as Array<
      [{ data: { status: string } }]
    >)[0][0];
    expect(arg.data.status).toBe('failed');
  });

  test('no-ops without log id', async () => {
    await markEmailLogProviderAccepted({
      logId: null,
      result: { status: 'success', data: { id: 'x' } },
    });
    expect(prisma.emailLog.update).not.toHaveBeenCalled();
  });
});

describe('duplicateCountsForLogs', () => {
  test('flags same kind and recipient within 24h', async () => {
    const now = new Date();
    prisma.emailLog.findMany.mockResolvedValue([
      { kind: 'invite', to: 'a@b.c', dedupeKey: null, createdAt: now },
      { kind: 'invite', to: 'a@b.c', dedupeKey: null, createdAt: now },
    ] as never);
    const flags = await duplicateCountsForLogs([
      { id: '1', kind: 'invite', to: 'a@b.c', dedupeKey: null, createdAt: now },
    ]);
    expect(flags.get('1')).toBe(2);
  });
});

describe('resendLastEventToStatus', () => {
  test('maps delivery events', () => {
    expect(resendLastEventToStatus('delivered')).toBe('delivered');
    expect(resendLastEventToStatus('bounced')).toBe('bounced');
    expect(resendLastEventToStatus('sent')).toBe('provider_accepted');
  });
});