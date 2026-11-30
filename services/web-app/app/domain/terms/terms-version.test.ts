import { describe, expect, test } from 'bun:test';
import {
  TERMS_VERSION,
  formatTermsUpdatedLabel,
  freeTierTermsAcceptance,
} from './terms-version';

describe('terms version', () => {
  test('the published version is the current /terms date and is easy to bump', () => {
    // Bump TERMS_VERSION (and this expectation) when PR #1026 lands.
    expect(TERMS_VERSION).toBe('2026-10-14');
    expect(formatTermsUpdatedLabel()).toBe('October 14, 2026');
    expect(formatTermsUpdatedLabel('2026-11-28')).toBe('November 28, 2026');
  });

  test('signup records the server time and the current version', () => {
    const now = new Date('2026-11-30T14:25:00.000Z');
    expect(freeTierTermsAcceptance(now)).toEqual({
      termsAcceptedAt: now,
      termsVersion: TERMS_VERSION,
    });
  });
});
