import { describe, expect, test } from 'bun:test';
import { action, loader } from './route';

describe('/api/csp-report', () => {
  test('rejects GET so the collector is not a document route', async () => {
    const response = await loader();
    expect(response.status).toBe(405);
  });

  test('accepts a CSP report and returns 204', async () => {
    const response = await action({
      request: new Request('https://yawp.school/api/csp-report', {
        method: 'POST',
        headers: { 'content-type': 'application/csp-report' },
        body: JSON.stringify({
          'csp-report': {
            'document-uri': 'https://yawp.school/app?token=secret',
            'violated-directive': 'script-src',
            'blocked-uri': 'https://evil.example/x.js',
          },
        }),
      }),
      params: {},
      context: {} as never,
    } as never);

    expect(response.status).toBe(204);
  });

  test('rejects oversized reports', async () => {
    const response = await action({
      request: new Request('https://yawp.school/api/csp-report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'x'.repeat(20_000),
      }),
      params: {},
      context: {} as never,
    } as never);

    expect(response.status).toBe(413);
  });
});
