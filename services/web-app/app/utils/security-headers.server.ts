import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import type { MiddlewareFunction } from 'react-router';
import { readLtiEmbedCookie } from './lti/handshake.server';

export const CSP_REPORT_PATH = '/api/csp-report';
export const CSP_REPORT_GROUP = 'csp-endpoint';

const nonceStorage = new AsyncLocalStorage<string>();

const POSTHOG_SCRIPT_HOSTS = [
  'https://us.i.posthog.com',
  'https://us-assets.i.posthog.com',
  'https://*.posthog.com',
  'https://*.i.posthog.com',
];

export function createCspNonce() {
  return randomBytes(16).toString('base64url');
}

export function getRequestCspNonce() {
  return nonceStorage.getStore() ?? '';
}

export function runWithCspNonce<T>(nonce: string, callback: () => T): T {
  return nonceStorage.run(nonce, callback);
}

function pathnameOf(request: Request) {
  return new URL(request.url).pathname.replace(/\.data$/, '');
}

export function isLtiPath(pathname: string) {
  return pathname === '/lti' || pathname.startsWith('/lti/');
}

export function isLtiEmbeddableRequest(request: Request) {
  return isLtiPath(pathnameOf(request)) || readLtiEmbedCookie(request);
}

export function buildContentSecurityPolicy({
  nonce,
  embeddable,
}: {
  nonce: string;
  embeddable: boolean;
}) {
  const scriptSrc = [
    "'self'",
    nonce ? `'nonce-${nonce}'` : null,
    ...POSTHOG_SCRIPT_HOSTS,
  ]
    .filter(Boolean)
    .join(' ');

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://us.i.posthog.com https://*.posthog.com https://*.i.posthog.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io",
    "frame-src 'self' blob: data:",
    "worker-src 'self' blob:",
    "form-action 'self'",
    embeddable ? null : "frame-ancestors 'self'",
    `report-uri ${CSP_REPORT_PATH}`,
    `report-to ${CSP_REPORT_GROUP}`,
  ];

  return directives.filter(Boolean).join('; ');
}

export function applySecurityHeaders(
  response: Response,
  request: Request,
  nonce: string
) {
  const headers = new Headers(response.headers);
  const embeddable = isLtiEmbeddableRequest(request);

  headers.set('Strict-Transport-Security', 'max-age=31536000');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }

  if (embeddable) {
    headers.delete('X-Frame-Options');
  } else if (!headers.has('X-Frame-Options')) {
    // SAMEORIGIN keeps clickjacking protection while allowing Yawp to iframe
    // its own PDFs and other same-origin documents.
    headers.set('X-Frame-Options', 'SAMEORIGIN');
  }

  headers.set(
    'Content-Security-Policy-Report-Only',
    buildContentSecurityPolicy({ nonce, embeddable })
  );
  headers.set(
    'Reporting-Endpoints',
    `${CSP_REPORT_GROUP}="${CSP_REPORT_PATH}"`
  );

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const securityHeadersMiddleware: MiddlewareFunction<Response> = async (
  { request },
  next
) => {
  const nonce = createCspNonce();
  return runWithCspNonce(nonce, async () => {
    const response = await next();
    if (!response) return response;
    return applySecurityHeaders(response, request, nonce);
  });
};
