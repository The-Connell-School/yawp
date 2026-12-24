import { describe, expect, test } from 'bun:test';
import { LTI_EMBED_COOKIE_NAME } from './lti/handshake.server';
import {
  applySecurityHeaders,
  buildContentSecurityPolicy,
  createCspNonce,
  isLtiEmbeddableRequest,
  securityHeadersMiddleware,
} from './security-headers.server';

function request(path: string, init?: RequestInit) {
  return new Request(`https://yawp.school${path}`, init);
}

describe('createCspNonce', () => {
  test('returns a non-empty unique token', () => {
    const first = createCspNonce();
    const second = createCspNonce();
    expect(first.length).toBeGreaterThanOrEqual(16);
    expect(second.length).toBeGreaterThanOrEqual(16);
    expect(first).not.toBe(second);
    expect(first).not.toBe('');
  });
});

describe('isLtiEmbeddableRequest', () => {
  test('treats LTI login, launch, and JWKS as embeddable', () => {
    expect(isLtiEmbeddableRequest(request('/lti/launch'))).toBe(true);
    expect(isLtiEmbeddableRequest(request('/lti/login'))).toBe(true);
    expect(isLtiEmbeddableRequest(request('/lti/jwks'))).toBe(true);
    expect(isLtiEmbeddableRequest(request('/lti/launch.data'))).toBe(true);
  });

  test('treats ordinary pages as not embeddable', () => {
    expect(isLtiEmbeddableRequest(request('/'))).toBe(false);
    expect(isLtiEmbeddableRequest(request('/app'))).toBe(false);
    expect(isLtiEmbeddableRequest(request('/auth/login'))).toBe(false);
  });

  test('keeps post-launch app pages embeddable when the LTI embed cookie is present', () => {
    expect(
      isLtiEmbeddableRequest(
        request('/app', {
          headers: { cookie: `${LTI_EMBED_COOKIE_NAME}=1` },
        })
      )
    ).toBe(true);
  });
});

describe('applySecurityHeaders', () => {
  test('adds HSTS, nosniff, Referrer-Policy, and SAMEORIGIN framing on ordinary responses', () => {
    const headers = applySecurityHeaders(
      new Response('ok', { headers: { 'content-type': 'text/html' } }),
      request('/'),
      'nonce-value'
    ).headers;

    expect(headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Referrer-Policy')).toBe(
      'strict-origin-when-cross-origin'
    );
    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(headers.get('Content-Security-Policy')).toBeNull();
    expect(headers.get('Content-Security-Policy-Report-Only')).toContain(
      "script-src 'self' 'nonce-nonce-value'"
    );
  });

  test('does not send X-Frame-Options on LTI launch so the LMS iframe can load it', () => {
    const headers = applySecurityHeaders(
      new Response('launch', { headers: { 'content-type': 'text/html' } }),
      request('/lti/launch', { method: 'POST' }),
      'nonce-value'
    ).headers;

    expect(headers.get('X-Frame-Options')).toBeNull();
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Content-Security-Policy-Report-Only')).not.toContain(
      "frame-ancestors 'none'"
    );
    expect(headers.get('Content-Security-Policy-Report-Only')).not.toContain(
      "frame-ancestors 'self'"
    );
  });

  test('does not send X-Frame-Options on /app after an LTI embed cookie is set', () => {
    const headers = applySecurityHeaders(
      new Response('app', { headers: { 'content-type': 'text/html' } }),
      request('/app', {
        headers: { cookie: `${LTI_EMBED_COOKIE_NAME}=1; en_session=abc` },
      }),
      'nonce-value'
    ).headers;

    expect(headers.get('X-Frame-Options')).toBeNull();
  });

  test('keeps SAMEORIGIN on same-origin PDF iframes used by assignment attachments', () => {
    const headers = applySecurityHeaders(
      new Response('pdf', { headers: { 'content-type': 'application/pdf' } }),
      request('/api/domain/assignment-prompt-attachment/asg-1'),
      'nonce-value'
    ).headers;

    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
  });
});

describe('buildContentSecurityPolicy', () => {
  test('allows PostHog, Google Fonts, nonced scripts, and a same-origin report path', () => {
    const policy = buildContentSecurityPolicy({
      nonce: 'abc123',
      embeddable: false,
    });

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("'nonce-abc123'");
    expect(policy).toContain('https://us.i.posthog.com');
    expect(policy).toContain('https://us-assets.i.posthog.com');
    expect(policy).toContain('https://fonts.googleapis.com');
    expect(policy).toContain('https://fonts.gstatic.com');
    expect(policy).toContain('report-uri /api/csp-report');
    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy).not.toContain('Content-Security-Policy:');
  });

  test('omits restrictive frame-ancestors when the response must stay LMS-embeddable', () => {
    const policy = buildContentSecurityPolicy({
      nonce: 'abc123',
      embeddable: true,
    });
    expect(policy).not.toContain('frame-ancestors');
  });
});

describe('securityHeadersMiddleware', () => {
  test('applies platform headers to the downstream response', async () => {
    const response = await securityHeadersMiddleware(
      {
        request: request('/privacy'),
        params: {},
        context: {} as never,
        url: new URL('https://yawp.school/privacy'),
        pattern: '*',
      },
      async () =>
        new Response('<html></html>', {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
    );

    expect(response?.headers.get('Strict-Transport-Security')).toBe(
      'max-age=31536000'
    );
    expect(response?.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(response?.headers.get('Content-Security-Policy')).toBeNull();
    const csp = response?.headers.get('Content-Security-Policy-Report-Only');
    expect(csp).toBeTruthy();
    const nonce = csp?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe('');
  });
});
