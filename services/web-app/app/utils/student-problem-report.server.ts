import { z } from 'zod';
import { readBoundedText } from './bounded-body.server';
import {
  sanitizeFeedbackUrl,
  type FeedbackInput,
} from './tester-feedback.server';

/**
 * "Report a problem" from the student Need help? menu. Students are pointed
 * to their teacher first and never shown a support email address; this lets
 * them flag a bug in the app without typing one. Reports land in the existing
 * TesterFeedback table (with the same five-per-ten-minutes limit), tagged so
 * they are easy to tell apart from tester notes.
 */
export const STUDENT_PROBLEM_REPORT_SOURCE =
  'Student report from the Need help? menu';
export const STUDENT_PROBLEM_REPORT_LIMIT = 2000;

export interface StudentProblemReportDependencies {
  getUserId(request: Request): Promise<string | null>;
  environment(): string;
  save(input: FeedbackInput): Promise<boolean>;
}

const submissionSchema = z.object({
  note: z.string().trim().min(1).max(STUDENT_PROBLEM_REPORT_LIMIT),
  url: z
    .string()
    .max(2048)
    .transform((value, ctx) => {
      try {
        return sanitizeFeedbackUrl(value);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Invalid app URL' });
        return z.NEVER;
      }
    }),
});

const json = (body: unknown, status: number) =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  });

export async function submitStudentProblemReport(
  request: Request,
  deps: StudentProblemReportDependencies
) {
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const userId = await deps.getUserId(request);
  if (!userId) return json({ ok: false, error: 'Sign in first.' }, 401);
  const body = await readBoundedText(request, 20_000);
  if (body === null) return json({ ok: false, error: 'Too long.' }, 413);
  const form = new URLSearchParams(body);
  const parsed = submissionSchema.safeParse({
    note: form.get('note') ?? '',
    url: form.get('url') ?? '',
  });
  if (!parsed.success)
    return json({ ok: false, error: 'Tell us what happened.' }, 400);
  try {
    const saved = await deps.save({
      userId,
      environment: deps.environment().slice(0, 100),
      userAgent: (request.headers.get('user-agent') || '').slice(0, 1000),
      url: parsed.data.url,
      whatIDid: STUDENT_PROBLEM_REPORT_SOURCE,
      whatHappened: parsed.data.note,
      whatIWish: '',
      severity: null,
    });
    if (!saved) return json({ ok: false, error: 'rate-limited' }, 429);
    return json({ ok: true }, 201);
  } catch {
    return json({ ok: false, error: 'Could not save.' }, 503);
  }
}
