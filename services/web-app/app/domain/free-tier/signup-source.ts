/** Allow-listed free-tier signup links. NCTE and other event QR codes stay on ?t=. */

export const SIGNUP_SOURCES = ['linkedin', 'facebook'] as const;

export type SignupSource = (typeof SIGNUP_SOURCES)[number];

const SIGNUP_SOURCE_TAG_PREFIX = 'src:';

export function signupSourceFromParam(
  value: string | null | undefined
): SignupSource | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === 'linkedin' || normalized === 'facebook') return normalized;
  return null;
}

export function signupSourceTag(source: SignupSource) {
  return `${SIGNUP_SOURCE_TAG_PREFIX}${source}`;
}

export function signupSourceFromTags(
  tags: readonly string[] | null | undefined
): SignupSource | null {
  for (const tag of tags ?? []) {
    if (!tag.startsWith(SIGNUP_SOURCE_TAG_PREFIX)) continue;
    const source = signupSourceFromParam(tag.slice(SIGNUP_SOURCE_TAG_PREFIX.length));
    if (source) return source;
  }
  return null;
}
