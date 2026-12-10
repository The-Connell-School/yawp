/**
 * How a lesson PDF is handed over: saved as a file (the default), or shown in
 * the page for the plan preview (Kevin, Dec 10).
 */

/** What the preview adds to the plan's PDF link to see it in the page. */
export const PLAN_PREVIEW_QUERY = 'view=inline';

export function wantsInlinePdf(url: URL): boolean {
  return url.searchParams.get('view') === 'inline';
}

/** The Content-Disposition: a plain-ASCII name for old browsers, and the real one. */
export function pdfDisposition(filename: string, { inline = false }: { inline?: boolean } = {}): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_');
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
