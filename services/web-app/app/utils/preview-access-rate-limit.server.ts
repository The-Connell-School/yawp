import {
  checkPreviewAccessRateLimits,
  clearPreviewAccessClientRateLimits,
  recordFailedPreviewAccessRateLimits,
  resetPreviewAccessRateLimitBucketsForTests,
} from './rate-limit.server';
import { getClientIp } from './ip.server';
import { createHash } from 'node:crypto';

function clientFingerprint(request: Request) {
  return createHash('sha256')
    .update(getClientIp(request))
    .digest('hex')
    .slice(0, 24);
}

export async function checkPreviewAccessAttempt(
  request: Request,
  now = Date.now()
) {
  const decision = await checkPreviewAccessRateLimits({
    request,
    nowMs: now,
  });
  return decision.allowed
    ? { allowed: true as const, retryAfter: 0 }
    : {
        allowed: false as const,
        retryAfter: decision.retryAfterSeconds,
      };
}

export async function recordFailedPreviewAccessAttempt(
  request: Request,
  now = Date.now()
) {
  await recordFailedPreviewAccessRateLimits({ request, nowMs: now });

  // Record only an irreversible client fingerprint. Never log the attempted code.
  console.warn(
    JSON.stringify({
      event: 'preview_access_failed',
      client: clientFingerprint(request),
    })
  );
}

export async function clearFailedPreviewAccessAttempts(request: Request) {
  await clearPreviewAccessClientRateLimits(request);
}

export async function resetPreviewAccessRateLimitForTests() {
  await resetPreviewAccessRateLimitBucketsForTests();
}
