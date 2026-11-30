import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  data,
  useLoaderData,
  useFetcher,
} from 'react-router';
import {
  checkTokenValidity,
  findAcquisitionTokenByCredential,
  recordAcquisitionTokenScan,
  redeemToken,
  submitWaitlist,
  waitlistInputSchema,
} from '~/domain/free-tier/service.server';
import { readOrMintScanDedupeCookie, readScanDedupeCookie } from '~/domain/free-tier/acquisition-token-scan.server';
import { RATE_LIMITS } from '~/config/rate-limits';
import { enforceUnauthByIpAndTarget } from '~/utils/rate-limit.server';
import { z } from 'zod';
import { readBoundedText } from '~/utils/bounded-body.server';
import { isPublicOnboardingV2Enabled, isSupportedSignupGrade } from '~/domain/free-tier/public-onboarding.server';
import { normalizeEmail } from '~/domain/free-tier/service.server';
import { sendBelowHsTeamContact } from '~/domain/free-tier/team-contact.server';
import { FreeTierWelcomeCard, FreeTierNameField, FreeTierSubmissionCard, FreeTierGradeField } from './WelcomePresentation';
import {
  FreeTierAuthCard,
  FreeTierButton,
  FreeTierFieldLabel,
  FreeTierTextInput,
} from '../free-tier/FreeTierAuthCard';
import { useState } from 'react';
import { CircleCheck, CircleAlert, Mail } from 'lucide-react';
import { requireFreeTierEnabled } from '~/utils/free-tier/free-tier-feature-gate.server';
import { FreeTierDevPrefillApplier } from './free-tier-dev-prefill-applier';
import { WhatIsYawpLink } from '~/components/what-is-yawp-link';
import { signupSourceFromParam } from '~/domain/free-tier/signup-source';

export async function loader({ request }: LoaderFunctionArgs) {
  await requireFreeTierEnabled();
  const onboardingV2 = await isPublicOnboardingV2Enabled();
  const url = new URL(request.url);
  const token = url.searchParams.get('t')?.trim();
  // ?src= is only for the open waitlist. An event token (?t=) keeps its own source.
  const signupSource = token ? null : signupSourceFromParam(url.searchParams.get('src'));
  if (!token)
    return {
      onboardingV2,
      mode: 'waitlist' as const,
      tokenValid: null,
      linkClosed: false as const,
      signupSource,
    };
  const cookie = await readOrMintScanDedupeCookie(request);
  const row = await findAcquisitionTokenByCredential(token);
  if (row) {
    await recordAcquisitionTokenScan({
      tokenId: row.id,
      dedupeCookie: cookie.value,
      userAgent: request.headers.get('user-agent'),
    });
  }
  const validity = await checkTokenValidity(token);
  const linkClosed =
    validity.valid === false &&
    (validity.reason === 'disabled' ||
      validity.reason === 'expired' ||
      validity.reason === 'exhausted');
  // A closed link never blocks anyone: show the normal waitlist form instead.
  const payload = linkClosed ? {
    onboardingV2,
    mode: 'waitlist' as const,
    tokenValid: null,
    linkClosed: false as const,
    signupSource: null,
  } : {
    onboardingV2,
    mode: 'token' as const,
    token,
    tokenValid: validity,
    linkClosed: false as const,
    signupSource: null,
  };
  if (cookie.setCookie) {
    return data(payload, { headers: { 'Set-Cookie': cookie.setCookie } });
  }
  return payload;
}

const formSchema = waitlistInputSchema;

type FreeTierSubmitSuccessInput = {
  redeemed?: boolean;
  bypassWaitlist?: boolean;
  email?: string;
};

export function freeTierSubmitSuccessCopy(
  submission: FreeTierSubmitSuccessInput | undefined
) {
  if (submission?.redeemed && submission.bypassWaitlist) {
    return {
      headline: 'Check your email',
      detail: submission.email ? `Your join link is on its way to ${submission.email}.` : 'Your join link is on its way.',
    };
  }
  return {
    headline: "You're on the list",
    detail: submission?.email ? `We will email ${submission.email} when your classroom is ready.` : "We will email you when your classroom is ready.",
  };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireFreeTierEnabled();
  const text = await readBoundedText(request, 4096);
  if (text === null) return { ok: false, error: 'invalid' as const };
  let formData: FormData;
  try {
    formData = await new Request(request.url, { method: 'POST', headers: request.headers, body: text }).formData();
  } catch { return { ok: false, error: 'invalid' as const }; }
  const onboardingV2 = await isPublicOnboardingV2Enabled();
  const intent = String(formData.get('intent') ?? 'waitlist');

  if (intent === 'talk_to_team') {
    const applicationId = String(formData.get('applicationId') ?? '').trim();
    if (!applicationId || formData.getAll('applicationId').length > 1) {
      return { ok: false as const, error: 'invalid' as const };
    }
    const gate = await enforceUnauthByIpAndTarget({
      request,
      route: '/api/free-tier/waitlist',
      targetKey: applicationId,
      perIpPerMinute: RATE_LIMITS.unauth.freeTierWaitlist.perIpPerMinute,
      perIpPerHour: RATE_LIMITS.unauth.freeTierWaitlist.perIpPerHour,
      perTargetPerHour: RATE_LIMITS.unauth.freeTierWaitlist.perEmailPerHour,
    });
    if (!gate.allowed) {
      return { ok: false as const, error: 'rate_limited' as const };
    }
    const delivered = await sendBelowHsTeamContact({ applicationId });
    if (!delivered.ok) {
      return { ok: false as const, error: 'invalid' as const };
    }
    return { ok: true as const, talkToTeamSent: true as const };
  }

  const raw = {
    name: String(formData.get('name') ?? ''),
    email: String(formData.get('email') ?? ''),
    schoolName: String(formData.get('schoolName') ?? ''),
    location: String(formData.get('location') ?? ''),
    gradeLevel: String(formData.get('gradeLevel') ?? ''),
    middleName: String(formData.get('middleName') ?? ''),
    token: String(formData.get('token') ?? ''),
  };

  const cfg =
    intent === 'redeem'
      ? RATE_LIMITS.unauth.freeTierToken
      : RATE_LIMITS.unauth.freeTierWaitlist;
  const gate = await enforceUnauthByIpAndTarget({
    request,
    route:
      intent === 'redeem' ? '/api/free-tier/token' : '/api/free-tier/waitlist',
    targetKey: raw.email.toLowerCase().slice(0, 320) || 'none',
    perIpPerMinute: cfg.perIpPerMinute,
    perIpPerHour: cfg.perIpPerHour,
    perTargetPerHour: cfg.perEmailPerHour,
  });
  if (!gate.allowed) {
    return { ok: false, error: 'rate_limited' as const };
  }

  if (raw.middleName.trim()) return { ok: true as const };

  if (onboardingV2) {
    // FormData.get must not silently accept a repeated field or a file value.
    if (['name', 'email', 'schoolName', 'location', 'gradeLevel', 'token', 'intent', 'src'].some(key => formData.getAll(key).length > 1 || formData.get(key) instanceof File)) {
      return { ok: false, error: 'invalid' as const };
    }
    const parsed = formSchema.safeParse({ name: raw.name, email: raw.email, schoolName: raw.schoolName, location: raw.location, gradeLevel: raw.gradeLevel, middleName: raw.middleName });
    if (!parsed.success) return { ok: false, error: 'invalid' as const };
    if (!isSupportedSignupGrade(parsed.data.gradeLevel)) return { ok: false, error: 'invalid_grade' as const };
    Object.assign(raw, parsed.data);
    // Every grade (K–12) joins the waitlist; admins approve from the queue.
  }

  if (intent === 'redeem') {
    const parsed = z
      .object({
        token: z.string().min(1).max(500),
        name: z.string().trim().min(1).max(200),
        email: z.string().email(),
        schoolName: z.string().trim().min(1).max(200),
        location: z.string().trim().min(1).max(200),
        gradeLevel: z.string().trim().min(1).max(50),
      })
      .safeParse(raw);
    if (!parsed.success) return { ok: false, error: 'invalid' as const };
    const result = await redeemToken(parsed.data, { scanDedupeCookie: await readScanDedupeCookie(request), ...(onboardingV2 ? { onboardingV2: true } : {}) });
    if (!result.ok) {
      // A closed, unknown or capped link never blocks anyone: fall back to the
      // normal waitlist (create-only, pending admin approval).
      const { token: _token, ...applicant } = parsed.data;
      if (onboardingV2) await submitWaitlist(applicant, { onboardingV2: true });
      else await submitWaitlist(applicant);
      return { ok: true as const };
    }
    if (result.bypassWaitlist) {
      const { sendReleaseEmailsForApplicationIds } =
        await import('~/domain/free-tier/approval-flow.server');
      const row = await import('~/utils/db.server').then((m) =>
        m.prisma.freeTierApplication.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
          select: { id: true },
        })
      );
      if (row) await sendReleaseEmailsForApplicationIds([row.id]);
    }
    return {
      ok: true as const,
      redeemed: true as const,
      bypassWaitlist: result.bypassWaitlist,
    };
  }

  const parsed = formSchema.safeParse({
    name: raw.name,
    email: raw.email,
    schoolName: raw.schoolName,
    location: raw.location,
    gradeLevel: raw.gradeLevel,
    middleName: raw.middleName,
  });
  if (!parsed.success) return { ok: false, error: 'invalid' as const };
  const signupSource = signupSourceFromParam(String(formData.get('src') ?? ''));
  const applicant = signupSource ? { ...parsed.data, src: signupSource } : parsed.data;
  if (onboardingV2) await submitWaitlist(applicant, { onboardingV2: true });
  else await submitWaitlist(applicant);
  return { ok: true as const };
}

export default function FreeTierLandingRoute() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const [submittedEmail, setSubmittedEmail] = useState('');
  const submitted = fetcher.data?.ok === true;
  const submitSuccess = submitted
    ? freeTierSubmitSuccessCopy({ ...fetcher.data, email: submittedEmail })
    : null;

  if (data.onboardingV2 && submitted) return <FreeTierSubmissionCard onboardingV2 bypassWaitlist={!!(fetcher.data && 'bypassWaitlist' in fetcher.data && fetcher.data.bypassWaitlist)} email={submittedEmail} />;

  const title = data.mode === 'token' && data.linkClosed
    ? 'This link is closed'
    : submitSuccess?.headline ?? 'Try Yawp! with your students';
  const subtitle = submitted || (data.mode === 'token' && data.linkClosed)
    ? undefined
    : data.mode === 'token' ? 'Sign up below to start your free Yawp! classroom.'
    : 'Join the waitlist. We let teachers in a group at a time.';

  const showRegistrationBox = !submitted && !(data.mode === 'token' && data.linkClosed);
  const whatIsYawpLink = showRegistrationBox ? (
    <p className="text-center text-sm">
      <WhatIsYawpLink className="underline underline-offset-2" />
    </p>
  ) : undefined;

  const contents = (
    <>

      {data.mode === 'token' && data.linkClosed ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            It expired, reached its limit, or was turned off.
          </p>
          <FreeTierButton asChild>
            <a href="/free">Join the waitlist</a>
          </FreeTierButton>
        </div>
      ) : submitSuccess ? (
        <div className="flex flex-col gap-4">
          {submitSuccess.detail ? (
            <p className="text-sm text-muted-foreground">
              {submitSuccess.detail}
            </p>
          ) : null}
        </div>
      ) : (
        <fetcher.Form method="post" className="flex flex-col gap-4" onSubmit={event => setSubmittedEmail(String(new FormData(event.currentTarget).get('email') ?? ''))}>
          <input
            type="hidden"
            name="intent"
            value={data.mode === 'token' ? 'redeem' : 'waitlist'}
          />
          {data.mode === 'token' && data.token ? (
            <input type="hidden" name="token" value={data.token} />
          ) : null}
          {data.signupSource ? (
            <input type="hidden" name="src" value={data.signupSource} />
          ) : null}
          <input
            type="text"
            name="middleName"
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
          />
          <FreeTierNameField onboardingV2={data.onboardingV2} />
          <FreeTierFieldLabel label="School email" htmlFor="email">
            <FreeTierTextInput id="email" name="email" type="email" placeholder="you@school.edu" required />
          </FreeTierFieldLabel>
          <FreeTierFieldLabel label="School name" htmlFor="schoolName">
            <FreeTierTextInput id="schoolName" name="schoolName" required />
          </FreeTierFieldLabel>
          <FreeTierFieldLabel label="Location" htmlFor="location">
            <FreeTierTextInput id="location" name="location" placeholder="City, state" required />
          </FreeTierFieldLabel>
          {data.onboardingV2 ? <FreeTierGradeField serverError={fetcher.data?.ok === false && fetcher.data.error === 'invalid_grade'} /> : (
            <FreeTierFieldLabel label="Grade level" htmlFor="gradeLevel">
              <FreeTierTextInput id="gradeLevel" name="gradeLevel" required />
            </FreeTierFieldLabel>
          )}
          {data.mode === 'token' &&
          data.tokenValid &&
          !data.tokenValid.valid ? (
            <p className="text-sm text-destructive" role="alert">
              This link is no longer valid.
            </p>
          ) : null}
          {fetcher.data?.ok === false &&
          fetcher.data.error === 'rate_limited' ? (
            <p className="text-sm text-destructive" role="alert">
              Too many attempts. Please wait and try again.
            </p>
          ) : null}
          {data.onboardingV2 && fetcher.data?.ok === false && fetcher.data.error === 'invalid' ? <p role="alert" className="text-sm text-destructive">We couldn’t save your details. Check the form and try again.</p> : null}
          <FreeTierButton type="submit" disabled={data.onboardingV2 && fetcher.state !== 'idle'}>
            {data.mode === 'token' ? 'Continue' : 'Join the waitlist'}
          </FreeTierButton>
        </fetcher.Form>
      )}
    </>
  );
  if (data.onboardingV2 && !submitted && !(data.mode === 'token' && data.linkClosed)) {
    return (
      <FreeTierWelcomeCard onboardingV2 eventLink={data.mode === 'token'} aboveCard={whatIsYawpLink}>
        <FreeTierDevPrefillApplier />
        {contents}
      </FreeTierWelcomeCard>
    );
  }
  return (
    <FreeTierAuthCard aboveCard={whatIsYawpLink} status={submitted || (data.mode === 'token' && data.linkClosed)} title={title} subtitle={subtitle} icon={data.mode === 'token' && data.linkClosed ? <CircleAlert /> : submitted ? (fetcher.data && 'bypassWaitlist' in fetcher.data && fetcher.data.bypassWaitlist ? <Mail /> : <CircleCheck />) : undefined}>
      {!submitted && !(data.mode === 'token' && data.linkClosed) ? (
        <FreeTierDevPrefillApplier />
      ) : null}
      {contents}
    </FreeTierAuthCard>
  );
}
