// These tests persist throttle state in Postgres, so they run when
// RATE_LIMIT_DB_TESTS=1 and DATABASE_URL points at a migrated database.
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { CLOUDFRONT_IPV4_RANGES } from './cloudfront-ranges.server';

const originalWarn = console.warn;
const enabled = process.env.RATE_LIMIT_DB_TESTS === '1';
const suite = enabled ? describe : describe.skip;
const limiter = enabled
  ? await import('./preview-access-rate-limit.server')
  : null;
const { prisma } = enabled
  ? await import('~/utils/db.server')
  : { prisma: null };

// A real CloudFront edge address (first published range, +1), so the shared helper
// recognises it as the trusted hop to skip.
const CLOUDFRONT_EDGE_IP = `${CLOUDFRONT_IPV4_RANGES[0]!.split('/')[0]!.replace(/\d+$/, (n) => String(Number(n) + 1))}`;

function request(clientIp: string, cloudFrontEdgeIp = CLOUDFRONT_EDGE_IP) {
  return new Request('https://preview.yawp.school/auth/preview-access', {
    method: 'POST',
    // Behind CloudFront the last hop is the CloudFront edge; the real client is the first non-CloudFront hop from the right.
    headers: { 'x-forwarded-for': `${clientIp}, ${cloudFrontEdgeIp}` },
  });
}

suite('preview access rate limit', () => {
  beforeEach(async () => {
    await limiter!.resetPreviewAccessRateLimitForTests();
    console.warn = mock(() => {});
  });

  afterEach(async () => {
    console.warn = originalWarn;
    await limiter!.resetPreviewAccessRateLimitForTests();
  });

  test('blocks a client after ten failures and keeps that block in the database', async () => {
    const attempt = request('203.0.113.10');
    const t0 = Date.now();
    for (let count = 0; count < 10; count += 1) {
      await limiter!.recordFailedPreviewAccessAttempt(attempt, t0);
    }

    expect(await limiter!.checkPreviewAccessAttempt(attempt, t0)).toEqual({
      allowed: false,
      retryAfter: expect.any(Number),
    });
    const blocked = await limiter!.checkPreviewAccessAttempt(attempt, t0);
    expect(blocked.retryAfter).toBeGreaterThan(0);

    const stored = await prisma!.rateLimitBucket.findMany({
      where: { key: { contains: 'preview-access' } },
    });
    expect(stored.length).toBeGreaterThan(0);

    expect(
      (await limiter!.checkPreviewAccessAttempt(attempt, t0 + 10 * 60 * 1000))
        .allowed
    ).toBe(true);
  });

  test('applies an aggregate brake across many client addresses', async () => {
    const t0 = Date.now();
    for (let count = 0; count < 100; count += 1) {
      await limiter!.recordFailedPreviewAccessAttempt(
        request(`203.0.113.${count + 1}`),
        t0
      );
    }

    expect(
      await limiter!.checkPreviewAccessAttempt(request('192.0.2.1'), t0)
    ).toEqual({
      allowed: false,
      retryAfter: expect.any(Number),
    });
  });

  test('a valid credential clears only that client failure bucket', async () => {
    const first = request('203.0.113.20');
    const second = request('203.0.113.21');
    const t0 = Date.now();
    for (let count = 0; count < 10; count += 1) {
      await limiter!.recordFailedPreviewAccessAttempt(first, t0);
      await limiter!.recordFailedPreviewAccessAttempt(second, t0);
    }

    await limiter!.clearFailedPreviewAccessAttempts(first);

    expect((await limiter!.checkPreviewAccessAttempt(first, t0)).allowed).toBe(
      true
    );
    expect((await limiter!.checkPreviewAccessAttempt(second, t0)).allowed).toBe(
      false
    );
  });

  test('a valid unlock still succeeds if clearing the client bucket fails', async () => {
    const attempt = request('203.0.113.30');
    const originalDeleteMany = prisma!.rateLimitBucket.deleteMany.bind(
      prisma!.rateLimitBucket
    );
    prisma!.rateLimitBucket.deleteMany = mock(async () => {
      throw new Error('rate limit bucket unavailable');
    }) as typeof prisma.rateLimitBucket.deleteMany;

    try {
      await limiter!.clearFailedPreviewAccessAttempts(attempt);
    } finally {
      prisma!.rateLimitBucket.deleteMany = originalDeleteMany;
    }
  });
});
