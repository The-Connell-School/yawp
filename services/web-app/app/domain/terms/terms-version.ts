/**
 * Terms of Service version a teacher agrees to at free-tier signup.
 * This is the "Last updated" date on `/terms`.
 *
 * Live text on main is October 14, 2026. When PR #1026 publishes the
 * IP-protection Terms, bump this to `2026-11-28` in that same change.
 */
export const TERMS_VERSION = '2026-10-14';

export const TERMS_ACCEPTANCE_REQUIRED_MESSAGE =
  'Please agree to the Terms of Service to create your account.';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** "Last updated" label for `/terms`. Reads {@link TERMS_VERSION}. */
export function formatTermsUpdatedLabel(version: string = TERMS_VERSION): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(version);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !month || Number(match[3]) < 1 || Number(match[3]) > 31) {
    throw new Error(`Invalid terms version: ${version}`);
  }
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

export type FreeTierTermsAcceptance = {
  termsAcceptedAt: Date;
  termsVersion: string;
};

/** Server clock and the current Terms version. The client cannot choose either. */
export function freeTierTermsAcceptance(now = new Date()): FreeTierTermsAcceptance {
  return { termsAcceptedAt: now, termsVersion: TERMS_VERSION };
}
