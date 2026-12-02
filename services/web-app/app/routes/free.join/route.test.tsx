import * as router from 'react-router';
import { beforeEach, expect, mock, test } from 'bun:test';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mockCardPageChromeForSsr } from '~/components/card-page-chrome.ssr-test-setup';
import {
  TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
  TERMS_VERSION,
} from '~/domain/terms/terms-version';

const peekSignedLink = mock(
  async (): Promise<
    | { ok: false; reason: 'expired' }
    | { ok: false; reason: 'used'; applicationId: string }
  > => ({ ok: false, reason: 'expired' })
);
const findUnique = mock(async () => ({
  email: 'teacher@school.edu',
  name: 'Ada',
  status: 'ACCOUNT_CREATED',
  releaseEmailCopyVersion: null,
}));
let loaderData: Record<string, unknown> = {
  ok: false,
  reason: 'expired',
};
let actionData: unknown;
const createFreeTierTeacherAccount = mock(
  async (_args: {
    token: string;
    name: string;
    passwordHash: string;
    termsAcceptedAt: Date;
    termsVersion: string;
  }) => ({
    ok: false as const,
    reason: 'invalid' as const,
  })
);

mockCardPageChromeForSsr({ signedIn: false });
mock.module('~/utils/free-tier/free-tier-feature-gate.server', () => ({
  requireFreeTierEnabled: async () => {},
}));
mock.module('~/domain/free-tier/signed-link.server', () => ({ peekSignedLink }));
mock.module('~/domain/free-tier/approval-flow.server', () => ({
  createFreeTierTeacherAccount,
}));
mock.module('~/utils/auth.server', () => ({
  getPasswordHash: async () => 'hashed-password',
  getSessionExpirationDate: () => new Date('2027-01-01T00:00:00.000Z'),
  sessionKey: 'sessionId',
}));
mock.module('~/utils/db.server', () => ({
  prisma: { freeTierApplication: { findUnique } },
}));
mock.module('react-router', () => ({
  ...router,
  useLoaderData: () => loaderData,
  useActionData: () => actionData,
  Form: ({ children, ...props }: { children?: ReactNode }) => (
    <form {...props}>{children}</form>
  ),
}));

const { action, loader, default: FreeJoinRoute } = await import('./route');

const readyJoin = {
  ok: true as const,
  token: 'release-token',
  email: 'teacher@school.edu',
  name: 'Ada',
  status: 'INVITED',
  onboardingV2: false,
};

beforeEach(() => {
  actionData = undefined;
  peekSignedLink.mockReset();
  findUnique.mockReset();
  createFreeTierTeacherAccount.mockReset();
  createFreeTierTeacherAccount.mockResolvedValue({
    ok: false,
    reason: 'invalid',
  });
  findUnique.mockResolvedValue({
    email: 'teacher@school.edu',
    name: 'Ada',
    status: 'ACCOUNT_CREATED',
    releaseEmailCopyVersion: null,
  });
});

function joinRequest(fields: Record<string, string>) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return {
    request: new Request('https://yawp.test/free/join', {
      method: 'POST',
      body,
    }),
  } as never;
}

function renderJoin() {
  const { StaticRouter } = require('react-router') as typeof import('react-router');
  return renderToStaticMarkup(
    <StaticRouter location="/free/join">
      <FreeJoinRoute />
    </StaticRouter>
  ).replace(/&#x27;/g, "'");
}

test('an expired invite keeps the 30-day copy and does not reveal an email', async () => {
  peekSignedLink.mockResolvedValue({ ok: false, reason: 'expired' });
  const result = await loader({
    request: new Request('https://yawp.test/free/join?t=expired-token'),
  } as never);
  expect(result).toEqual({ ok: false, reason: 'expired' });
  expect(findUnique).not.toHaveBeenCalled();
  loaderData = result;
  const html = renderJoin();
  expect(html).toContain("This invite link isn't valid");
  expect(html).toContain('Invites last 30 days.');
  expect(html).not.toContain('already used');
  expect(html).not.toContain('teacher@school.edu');
});

test('a used invite says it was used and links to sign-in with the teacher email', async () => {
  peekSignedLink.mockResolvedValue({
    ok: false,
    reason: 'used',
    applicationId: 'app-1',
  });
  const result = await loader({
    request: new Request('https://yawp.test/free/join?t=used-token'),
  } as never);
  expect(findUnique).toHaveBeenCalledTimes(1);
  expect(result).toEqual({
    ok: false,
    reason: 'used',
    email: 'teacher@school.edu',
    signInHref: '/auth/login?email=teacher%40school.edu',
  });
  loaderData = result;
  const html = renderJoin();
  expect(html).toContain('This invite was already used');
  expect(html).toContain(
    'already used to create an account for teacher@school.edu'
  );
  expect(html).toContain('href="/auth/login?email=teacher%40school.edu"');
  expect(html).toContain('Sign in');
  expect(html).not.toContain('Invites last 30 days.');
});

test('a used invite with an unsafe stored email still offers sign-in without prefilling', async () => {
  peekSignedLink.mockResolvedValue({
    ok: false,
    reason: 'used',
    applicationId: 'app-1',
  });
  findUnique.mockResolvedValue({
    email: 'teacher@school.edu\nBcc:evil@example.com',
    name: 'Ada',
    status: 'ACCOUNT_CREATED',
    releaseEmailCopyVersion: null,
  });
  const result = await loader({
    request: new Request('https://yawp.test/free/join?t=used-token'),
  } as never);
  expect(result).toEqual({
    ok: false,
    reason: 'used',
    email: null,
    signInHref: '/auth/login',
  });
  loaderData = result;
  const html = renderJoin();
  expect(html).toContain('href="/auth/login"');
  expect(html).not.toContain('Bcc:');
  expect(html).toContain('This invite link was already used. Sign in');
});

test('a released teacher must check the terms box before creating an account', () => {
  loaderData = readyJoin;
  const html = renderJoin();
  const checkbox = html.match(/<input[^>]*name="acceptTerms"[^>]*>/)?.[0] ?? '';
  expect(checkbox).toContain('value="on"');
  expect(checkbox).toContain('required');
  expect(checkbox).toContain('bg-input-background');
  expect(checkbox).not.toContain('checked');
  expect(html).toContain('I have read and agree to the');
  expect(html).toContain(
    'including not copying Yawp! content or using it to build a competing product.'
  );
  expect(html).toContain('href="/terms"');
  expect(html).toContain('href="/privacy"');
  expect(html).toContain('target="_blank"');
  expect(html).toContain('Create account');
  const termsAt = html.indexOf('href="/terms"');
  const privacyAt = html.indexOf('href="/privacy"');
  const buttonAt = html.indexOf('Create account');
  const confirmAt = html.indexOf('Confirm password');
  expect(confirmAt).toBeLessThan(termsAt);
  expect(termsAt).toBeLessThan(privacyAt);
  expect(privacyAt).toBeLessThan(buttonAt);
});

test('the terms error is shown when the server rejects a missing agreement', () => {
  loaderData = readyJoin;
  actionData = {
    ok: false,
    reason: 'terms_required',
    error: TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
  };
  const html = renderJoin();
  expect(html).toContain(TERMS_ACCEPTANCE_REQUIRED_MESSAGE);
});

test('the action rejects a submission without acceptTerms and does not create an account', async () => {
  const result = await action(
    joinRequest({
      token: 'release-token',
      name: 'Ada Lovelace',
      password: 'secret1',
      confirmPassword: 'secret1',
      termsVersion: '1999-01-01',
    })
  );
  expect(result).toEqual({
    ok: false,
    reason: 'terms_required',
    error: TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
  });
  expect(createFreeTierTeacherAccount).not.toHaveBeenCalled();
});

test('the action stores the agreement date and current terms version', async () => {
  const before = Date.now();
  await action(
    joinRequest({
      token: 'release-token',
      name: 'Ada Lovelace',
      password: 'secret1',
      confirmPassword: 'secret1',
      acceptTerms: 'on',
      termsVersion: '1999-01-01',
    })
  );
  const after = Date.now();
  expect(createFreeTierTeacherAccount).toHaveBeenCalledTimes(1);
  const args = createFreeTierTeacherAccount.mock.calls[0]![0];
  expect(args.token).toBe('release-token');
  expect(args.name).toBe('Ada Lovelace');
  expect(args.passwordHash).toBe('hashed-password');
  expect(args.termsVersion).toBe(TERMS_VERSION);
  expect(args.termsAcceptedAt).toBeInstanceOf(Date);
  expect(args.termsAcceptedAt.getTime()).toBeGreaterThanOrEqual(before);
  expect(args.termsAcceptedAt.getTime()).toBeLessThanOrEqual(after);
});
