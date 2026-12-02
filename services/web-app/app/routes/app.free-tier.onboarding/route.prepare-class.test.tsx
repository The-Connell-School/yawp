import { afterAll, expect, mock, test } from 'bun:test';

afterAll(() => {
  mock.restore();
});

mock.module('~/utils/free-tier/free-tier-feature-gate.server', () => ({
  requireFreeTierEnabled: async () => {},
}));
mock.module('~/utils/auth.server', () => ({
  requireUserId: async () => 'user-1',
}));
mock.module('~/utils/db.server', () => ({
  prisma: {
    freeTierApplication: {
      findFirst: async () => ({
        id: 'app-1',
        status: 'ACCOUNT_CREATED',
        organizationId: null,
        starterClassName: null,
        starterClassGrade: null,
      }),
    },
  },
}));
mock.module('~/domain/free-tier/approval-flow.server', () => ({
  submitAdminDetails: async () => {
    throw new Error('submitAdminDetails should not run');
  },
}));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFeatureFlagEnabled: async () => true,
}));

const saveClassPreparation = mock(async () => ({ ok: true as const }));
mock.module('~/domain/free-tier/class-preparation.server', () => ({
  isClassPreparationEnabled: async () => true,
  saveClassPreparation,
}));

const constraintError = Object.assign(new Error(
  'Database error. Code: `23514`. Message: `new row for relation "FreeTierApplication" violates check constraint "FreeTierApplication_starterClassGrade_check"`'
), {
  name: 'PrismaClientKnownRequestError',
  code: 'P2039',
});

async function postPrepareClass() {
  const { action } = await import('./route');
  return action({
    request: new Request('https://yawp.test/app/free-tier/onboarding', {
      method: 'POST',
      body: new URLSearchParams({
        intent: 'prepare-class',
        className: 'ELA 7',
        grade: '7',
      }),
    }),
  } as never);
}

test('prepare-class returns a form error instead of throwing on the grade check', async () => {
  saveClassPreparation.mockImplementationOnce(async () => {
    throw constraintError;
  });
  const result = await postPrepareClass();
  expect(result).toMatchObject({
    ok: false,
    reason: 'save_failed',
    values: { className: 'ELA 7', grade: '7' },
    errors: { grade: 'Choose a grade from 6 through 12, or mixed grades.' },
  });
});

test('prepare-class returns a generic save failure, not Oops, for other thrown errors', async () => {
  saveClassPreparation.mockImplementationOnce(async () => {
    throw new Error('connection reset');
  });
  const result = await postPrepareClass();
  expect(result).toMatchObject({
    ok: false,
    reason: 'save_failed',
    values: { className: 'ELA 7', grade: '7' },
  });
  expect((result as { errors?: { grade?: string } }).errors).toBeUndefined();
});

test('prepare-class redirects after a successful grade 7 save', async () => {
  saveClassPreparation.mockImplementationOnce(async () => ({ ok: true as const }));
  const result = await postPrepareClass();
  expect(result).toBeInstanceOf(Response);
  const res = result as Response;
  expect(res.status).toBe(302);
  expect(res.headers.get('location')).toBe(
    '/app/free-tier/onboarding?step=administrator'
  );
});
