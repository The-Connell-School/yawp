import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  redirect,
  useLoaderData,
  useActionData,
} from 'react-router';
import { CircleAlert } from 'lucide-react';
import { Form } from 'react-router';
import { peekSignedLink } from '~/domain/free-tier/signed-link.server';
import { createFreeTierTeacherAccount } from '~/domain/free-tier/approval-flow.server';
import {
  getPasswordHash,
  getSessionExpirationDate,
  sessionKey,
} from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { authSessionStorage } from '~/cookie-session-storages/authentication.server';
import {
  PasswordAndConfirmPasswordSchema,
  NameSchema,
} from '~/utils/schemas/user';
import { z } from 'zod';
import {
  FreeTierAuthCard,
  FreeTierButton,
  FreeTierFieldLabel,
  FreeTierTextInput,
} from '../free-tier/FreeTierAuthCard';
import { requireFreeTierEnabled } from '~/utils/free-tier/free-tier-feature-gate.server';
import {
  loginPathWithEmail,
  safeLoginEmailPrefill,
} from '~/utils/safe-login-email';
import {
  TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
  freeTierTermsAcceptance,
} from '~/domain/terms/terms-version';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireFreeTierEnabled();
  const token = new URL(request.url).searchParams.get('t') ?? '';
  if (!token) return { ok: false as const, reason: 'missing' as const };
  const peek = await peekSignedLink({ token, expectedPurpose: 'RELEASE' });
  if (!peek.ok) {
    if (peek.reason === 'used') {
      const email = peek.applicationId
        ? (
            await prisma.freeTierApplication.findUnique({
              where: { id: peek.applicationId },
              select: { email: true },
            })
          )?.email
        : null;
      const safeEmail = safeLoginEmailPrefill(email);
      return {
        ok: false as const,
        reason: 'used' as const,
        email: safeEmail,
        signInHref: loginPathWithEmail(safeEmail),
      };
    }
    return { ok: false as const, reason: peek.reason };
  }
  const app = await prisma.freeTierApplication.findUnique({
    where: { id: peek.applicationId },
    select: { email: true, name: true, status: true, releaseEmailCopyVersion: true },
  });
  if (!app) return { ok: false as const, reason: 'invalid' as const };
  return {
    ok: true as const,
    token,
    email: app.email,
    name: app.name,
    status: app.status,
    onboardingV2: app.releaseEmailCopyVersion === 'free-tier-onboarding-v2',
  };
}

const Schema = z
  .object({ name: NameSchema })
  .and(PasswordAndConfirmPasswordSchema);

export async function action({ request }: ActionFunctionArgs) {
  await requireFreeTierEnabled();
  const formData = await request.formData();
  if (formData.get('acceptTerms') !== 'on') {
    return {
      ok: false as const,
      reason: 'terms_required' as const,
      error: TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
    };
  }
  const token = String(formData.get('token') ?? '');
  const parsed = Schema.safeParse({
    name: formData.get('name'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });
  if (!parsed.success || !token) {
    return { ok: false as const };
  }
  const hash = await getPasswordHash(parsed.data.password);
  const created = await createFreeTierTeacherAccount({
    token,
    name: parsed.data.name,
    passwordHash: hash,
    ...freeTierTermsAcceptance(),
  });
  if (!created.ok) {
    if (created.reason === 'sign_in_required') {
      throw redirect(
        `/auth/login?redirectTo=${encodeURIComponent('/app/free-tier/onboarding')}&message=existing_account`
      );
    }
    return { ok: false as const, reason: created.reason };
  }

  const session = await prisma.session.create({
    data: {
      expirationDate: getSessionExpirationDate(),
      userId: created.userId,
    },
    select: { id: true },
  });
  const authSession = await authSessionStorage.getSession();
  authSession.set(sessionKey, session.id);
  throw redirect('/app/free-tier/onboarding', {
    headers: {
      'set-cookie': await authSessionStorage.commitSession(authSession),
    },
  });
}

export default function FreeJoinRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  if (!data.ok) {
    if (data.reason === 'used') {
      return (
        <FreeTierAuthCard title="This invite was already used" icon={<CircleAlert />}>
          <p className="text-sm text-muted-foreground">
            {data.email
              ? `This invite link was already used to create an account for ${data.email}. Sign in to open your classroom.`
              : 'This invite link was already used. Sign in to open your classroom.'}
          </p>
          <FreeTierButton asChild>
            <a href={data.signInHref}>Sign in</a>
          </FreeTierButton>
        </FreeTierAuthCard>
      );
    }
    return (
      <FreeTierAuthCard title="This invite link isn't valid" icon={<CircleAlert />}>
        <p className="text-sm text-muted-foreground">
          It may have expired. Invites last 30 days.
        </p>
      </FreeTierAuthCard>
    );
  }

  return (
    <FreeTierAuthCard
      title={data.onboardingV2 ? 'Welcome to Yawp!' : 'Create your free classroom'}
      subtitle={data.onboardingV2
        ? 'Your free license covers one class of up to 30 students. Start by creating your account. Next, you’ll set up your class.'
        : "You're in. Set up your account."}
    >
      {actionData && !actionData.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {'error' in actionData && actionData.error
            ? actionData.error
            : 'Check your name and matching passwords, then try again. If your invite expired, request a new link.'}
        </p>
      ) : null}
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="token" value={data.token} />
        <FreeTierFieldLabel label="Your name" htmlFor="name">
          <FreeTierTextInput
            id="name"
            name="name"
            defaultValue={data.name}
            required
          />
        </FreeTierFieldLabel>
        <FreeTierFieldLabel label="School email">
          <FreeTierTextInput value={data.email} readOnly className="bg-muted" />
        </FreeTierFieldLabel>
        <FreeTierFieldLabel label="Password" htmlFor="password" hint="At least 6 characters.">
          <FreeTierTextInput
            id="password"
            name="password"
            type="password"
            required
          />
        </FreeTierFieldLabel>
        <FreeTierFieldLabel label="Confirm password" htmlFor="confirmPassword">
          <FreeTierTextInput
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
          />
        </FreeTierFieldLabel>
        <label className="flex items-start gap-2 text-left text-sm text-card-foreground">
          <input
            id="acceptTerms"
            name="acceptTerms"
            type="checkbox"
            value="on"
            required
            className="mt-0.5 h-4 w-4 shrink-0 rounded-sm border border-input bg-input-background accent-[hsl(var(--primary))]"
          />
          <span>
            I have read and agree to the{' '}
            <a
              className="underline underline-offset-2"
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
            >
              Terms of Service
            </a>{' '}
            and{' '}
            <a
              className="underline underline-offset-2"
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy Policy
            </a>
            , including not copying Yawp! content or using it to build a
            competing product.
          </span>
        </label>
        <FreeTierButton type="submit">Create account</FreeTierButton>
      </Form>
    </FreeTierAuthCard>
  );
}
