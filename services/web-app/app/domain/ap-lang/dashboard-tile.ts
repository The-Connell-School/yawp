import { isApLangAssignmentTypeKind } from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';

export const AP_LANG_HOMEPAGE_HREF = '/app/ap-lang';
export const AP_LANG_TILE_TITLE = 'AP Lang Essay Practice';

/**
 * With `ap_lang_practice` on, the dashboard shows one AP Lang tile, where the
 * first AP Lang type was, opening the AP Lang homepage (Brian, Dec 10: all
 * three essays live under one AP Lang entry). Everything else is unchanged.
 */
export function groupApLangDashboardTiles<
  T extends { id: string; title?: string | null; kind?: string | null },
>(types: readonly T[], enabled: boolean): Array<T & { homeHref?: string }> {
  if (!enabled) return [...types];
  const out: Array<T & { homeHref?: string }> = [];
  let placed = false;
  for (const type of types) {
    if (!isApLangAssignmentTypeKind(type.kind)) {
      out.push(type);
      continue;
    }
    if (placed) continue;
    placed = true;
    out.push({ ...type, title: AP_LANG_TILE_TITLE, homeHref: AP_LANG_HOMEPAGE_HREF });
  }
  return out;
}
