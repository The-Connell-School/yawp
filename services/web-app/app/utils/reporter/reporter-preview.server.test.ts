import { beforeEach, describe, expect, mock, test } from 'bun:test';

let v2Enabled = false;
mock.module('~/domain/free-tier/inapp-feature-gate.server', () => ({
  isFreeTierInappV2Enabled: async () => v2Enabled,
}));

let applicationStatus: string | null = null;
mock.module('~/utils/db.server', () => ({
  prisma: {
    freeTierApplication: {
      findFirst: async () =>
        applicationStatus ? { status: applicationStatus } : null,
    },
  },
}));

const { getReporterPreviewState } = await import(
  './reporter-preview.server.ts'
);

function access(overrides: { allowed?: boolean; isTeacher?: boolean } = {}) {
  return {
    allowed: false,
    isTeacher: true,
    membership: {
      role: 'TEACHER',
      organization: { id: 'org-1', plan: 'FREE_CLASSROOM' },
    },
    ...overrides,
  } as any;
}

beforeEach(() => {
  v2Enabled = false;
  applicationStatus = null;
});

describe('Reporter preview state', () => {
  test('opens Reporter for anyone with access', async () => {
    expect(await getReporterPreviewState(access({ allowed: true }))).toEqual({
      kind: 'open',
    });
  });

  test('locks Reporter for a free teacher waiting on approval', async () => {
    v2Enabled = true;
    applicationStatus = 'SENT';
    expect(await getReporterPreviewState(access())).toEqual({
      kind: 'locked',
      variant: 'pending',
    });
  });

  test('uses the site-license card once the classroom is approved', async () => {
    v2Enabled = true;
    applicationStatus = 'APPROVED';
    expect(await getReporterPreviewState(access())).toEqual({
      kind: 'locked',
      variant: 'site-license',
    });
  });

  test('hides Reporter when the free-tier flag is off', async () => {
    expect(await getReporterPreviewState(access())).toEqual({
      kind: 'hidden',
    });
  });

  test('hides Reporter from students', async () => {
    v2Enabled = true;
    expect(
      await getReporterPreviewState(access({ isTeacher: false }))
    ).toEqual({ kind: 'hidden' });
  });
});
