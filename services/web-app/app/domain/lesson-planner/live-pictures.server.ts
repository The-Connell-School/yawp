/**
 * Finding the deck's pictures while it is written, for the miniatures on the
 * loading screen (Kevin, Dec 3). Each slide names its picture's subject by its
 * Wikipedia article as it is written, so its lead picture is asked for then,
 * one small request beside the planner's reply, never in its way: the planner
 * is not waited on, and a lookup that fails or comes late is simply not drawn.
 *
 * The same rules as the finished deck's pictures, minus the second look: free
 * pictures only, no maps or logos, and never a picture only a teacher may
 * choose. The finished deck is still pictured whole after the reply.
 */
import { wikimediaHeaders } from './found-pictures.server';
import type { LivePicture } from './live-pictures';
import { FOR_THE_TEACHER, NOT_A_PICTURE } from './picture-lookup.server';
import { pictureKey, wantedPictures } from './picture-wants';
import type { Slide } from './slide-deck';

const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
/** As many as the finished deck keeps. */
const MAX_PICTURES = 12;
const TIMEOUT_MS = 4_000;
/** Big enough for a miniature, small enough to arrive at once. */
const THUMB_WIDTH = '480';

type PageAnswer = {
  query?: {
    pages?: Record<string, Record<string, any>>;
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
  };
} | null;

function pictureOf(page: Record<string, any>): LivePicture | null {
  if ('missing' in page || !page.thumbnail?.source) return null;
  const title = String(page.title ?? '');
  const file = String(page.pageimage ?? '');
  if (NOT_A_PICTURE.test(file) || FOR_THE_TEACHER.test(`${title} ${page.description ?? ''} ${file}`)) return null;
  return {
    url: String(page.thumbnail.source),
    width: typeof page.thumbnail.width === 'number' ? page.thumbnail.width : null,
    height: typeof page.thumbnail.height === 'number' ? page.thumbnail.height : null,
    title,
  };
}

/** The article's lead picture from a `pageimages` answer about one subject, when it is one to show. */
export function readPreviewPicture(answer: unknown): LivePicture | null {
  const pages = (answer as PageAnswer)?.query?.pages;
  if (!pages) return null;
  const page = Object.values(pages).find((p) => !('missing' in p) && p.thumbnail?.source);
  return page ? pictureOf(page) : null;
}

/**
 * Each subject asked, to its picture, from one answer about several: through
 * Wikipedia's own spelling and its redirects. One file goes to one subject
 * (Icarus and Daedalus share a mosaic): the first to ask keeps it.
 */
export function readPreviewPictures(answer: unknown, subjects: string[]): Map<string, LivePicture> {
  const query = (answer as PageAnswer)?.query;
  const found = new Map<string, LivePicture>();
  if (!query?.pages) return found;
  const hops = new Map<string, string>();
  for (const hop of [...(query.normalized ?? []), ...(query.redirects ?? [])]) hops.set(pictureKey(hop.from), hop.to);
  const byTitle = new Map<string, Record<string, any>>();
  for (const page of Object.values(query.pages)) if (page.title) byTitle.set(pictureKey(String(page.title)), page);
  const files = new Set<string>();
  for (const subject of subjects) {
    let title = subject;
    for (let i = 0; i < 4 && hops.has(pictureKey(title)); i += 1) title = hops.get(pictureKey(title))!;
    const page = byTitle.get(pictureKey(title));
    const picture = page ? pictureOf(page) : null;
    if (!picture || files.has(String(page!.pageimage))) continue;
    files.add(String(page!.pageimage));
    found.set(pictureKey(subject), picture);
  }
  return found;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Wikimedia refuses bursts (Dec 3: seven lookups at once, six refused, and
 * the finished deck's own lookups would be refused after them). So the
 * subjects written while a request is out wait for it, and go together in
 * the next: one request at a time, a few for a whole deck.
 */
export class LivePictureFinder {
  private asked = new Set<string>();
  private queue: Array<{ key: string; subject: string }> = [];
  private running: Promise<void> | null = null;
  private fetcher: typeof fetch;
  private onPicture: (key: string, picture: LivePicture) => void;

  constructor({ fetcher = fetch, onPicture }: { fetcher?: typeof fetch; onPicture: (key: string, picture: LivePicture) => void }) {
    this.fetcher = fetcher;
    this.onPicture = onPicture;
  }

  /** A slide just written: ask for each picture it wants that no slide has asked for yet. */
  slide(slide: Slide): void {
    for (const want of wantedPictures({ slides: [slide] })) {
      const key = pictureKey(want.subject);
      if (!key || this.asked.has(key) || this.asked.size >= MAX_PICTURES) continue;
      this.asked.add(key);
      this.queue.push({ key, subject: want.subject });
    }
    if (this.queue.length && !this.running) this.running = this.drain();
  }

  /** Every lookup asked so far, done (for tests; the planner never waits on them). */
  async settled(): Promise<void> {
    while (this.running) await this.running;
  }

  private async drain(): Promise<void> {
    try {
      while (this.queue.length) {
        const batch = this.queue.splice(0, MAX_PICTURES);
        const found = await this.find(batch.map((item) => item.subject));
        for (const { key } of batch) {
          const picture = found.get(key);
          if (picture) this.onPicture(key, picture);
        }
      }
    } finally {
      this.running = null;
    }
  }

  private async find(subjects: string[]): Promise<Map<string, LivePicture>> {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      redirects: '1',
      titles: subjects.join('|'),
      prop: 'pageimages|description',
      piprop: 'thumbnail|name',
      pithumbsize: THUMB_WIDTH,
      pilicense: 'free',
    });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await this.fetcher(`${WIKIPEDIA_API}?${params}`, {
          headers: wikimediaHeaders(),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        // Busy: once more after a breath, then go without.
        if (response.status === 429 && attempt === 0) {
          await sleep(1_500);
          continue;
        }
        if (!response.ok) return new Map();
        return readPreviewPictures(await response.json(), subjects);
      } catch {
        // A preview picture is never worth an error.
        return new Map();
      }
    }
    return new Map();
  }
}
