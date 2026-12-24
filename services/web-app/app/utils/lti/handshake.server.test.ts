import { describe, expect, test } from 'bun:test';
import {
  LTI_EMBED_COOKIE_NAME,
  ltiEmbedClearCookieHeader,
  ltiEmbedSetCookieHeader,
  readLtiEmbedCookie,
} from './handshake.server';

describe('LTI embed cookie', () => {
  test('sets a host-only embed cookie that cross-site LMS iframes can keep on HTTPS', () => {
    const header = ltiEmbedSetCookieHeader(
      new Request('https://yawp.school/lti/launch', { method: 'POST' })
    );
    expect(header).toContain(`${LTI_EMBED_COOKIE_NAME}=1`);
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Path=/');
    expect(header).toContain('SameSite=None');
    expect(header).toContain('Secure');
  });

  test('uses Lax on local HTTP so the Blackboard mock can complete a launch', () => {
    const header = ltiEmbedSetCookieHeader(
      new Request('http://localhost:5176/lti/launch', { method: 'POST' })
    );
    expect(header).toContain('SameSite=Lax');
    expect(header).not.toContain('SameSite=None');
  });

  test('reads and clears the embed cookie', () => {
    const request = new Request('https://yawp.school/app', {
      headers: { cookie: `${LTI_EMBED_COOKIE_NAME}=1` },
    });
    expect(readLtiEmbedCookie(request)).toBe(true);
    expect(ltiEmbedClearCookieHeader(request)).toContain(
      `${LTI_EMBED_COOKIE_NAME}=;`
    );
  });
});
