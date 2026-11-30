import { describe, expect, mock, test } from 'bun:test';
import type { FeedbackInput } from './tester-feedback.server';
import {
  STUDENT_PROBLEM_REPORT_SOURCE,
  submitStudentProblemReport,
} from './student-problem-report.server';

function deps(overrides: Partial<Parameters<typeof submitStudentProblemReport>[1]> = {}) {
  const save = mock(async (_input: FeedbackInput) => true);
  return {
    save,
    deps: {
      getUserId: async () => 'student-1',
      environment: () => 'production',
      save,
      ...overrides,
    },
  };
}

function post(body: Record<string, string>) {
  return new Request('http://localhost/api/student-problem-report', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'test-agent',
    },
    body: new URLSearchParams(body).toString(),
  });
}

describe('submitStudentProblemReport', () => {
  test('saves the note with the account and page, tagged as a student report', async () => {
    const { deps: d, save } = deps();
    const res = await submitStudentProblemReport(
      post({ note: '  I clicked Submit and nothing happened.  ', url: '/app/classes/abc?tab=work' }),
      d
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(save).toHaveBeenCalledTimes(1);
    const saved = save.mock.calls[0][0];
    expect(saved.userId).toBe('student-1');
    expect(saved.url).toBe('/app/classes/abc?tab=work');
    expect(saved.whatHappened).toBe('I clicked Submit and nothing happened.');
    expect(saved.whatIDid).toBe(STUDENT_PROBLEM_REPORT_SOURCE);
    expect(saved.environment).toBe('production');
    expect(saved.userAgent).toBe('test-agent');
  });

  test('strips token-like query values from the page', async () => {
    const { deps: d, save } = deps();
    await submitStudentProblemReport(
      post({ note: 'broken', url: '/app/x?token=abc&tab=1' }),
      d
    );
    expect(save.mock.calls[0][0].url).toBe('/app/x?tab=1');
  });

  test('requires sign-in', async () => {
    const { deps: d, save } = deps({ getUserId: async () => null });
    const res = await submitStudentProblemReport(post({ note: 'x', url: '/app' }), d);
    expect(res.status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });

  test('rejects an empty note and pages outside the app', async () => {
    const { deps: d, save } = deps();
    expect(
      (await submitStudentProblemReport(post({ note: '   ', url: '/app' }), d)).status
    ).toBe(400);
    expect(
      (await submitStudentProblemReport(post({ note: 'hi', url: 'https://evil.test/app' }), d)).status
    ).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  test('returns 429 when the per-user limit is hit, 503 when saving fails', async () => {
    const limited = deps({ save: async () => false });
    expect(
      (await submitStudentProblemReport(post({ note: 'x', url: '/app' }), limited.deps)).status
    ).toBe(429);
    const failing = deps({
      save: async () => {
        throw new Error('db down');
      },
    });
    expect(
      (await submitStudentProblemReport(post({ note: 'x', url: '/app' }), failing.deps)).status
    ).toBe(503);
  });

  test('only accepts POST', async () => {
    const { deps: d } = deps();
    const res = await submitStudentProblemReport(
      new Request('http://localhost/api/student-problem-report'),
      d
    );
    expect(res.status).toBe(405);
  });
});
