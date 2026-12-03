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

/** The article's lead picture from a `pageimages` answer, when it is one to show. */
export function readPreviewPicture(answer: unknown): LivePicture | null {
  const pages = (answer as { query?: { pages?: Record<string, Record<string, any>> } } | null)?.query?.pages;
  if (!pages) return null;
  for (const page of Object.values(pages)) {
    if ('missing' in page || !page.thumbnail?.source) continue;
    const title = String(page.title ?? '');
    const file = String(page.pageimage ?? '');
    const said = `${title} ${page.description ?? ''} ${file}`;
    if (NOT_A_PICTURE.test(file) || FOR_THE_TEACHER.test(said)) return null;
    return {
      url: String(page.thumbnail.source),
      width: typeof page.thumbnail.width === 'number' ? page.thumbnail.width : null,
      height: typeof page.thumbnail.height === 'number' ? page.thumbnail.height : null,
      title,
    };
  }
  return null;
}

export class LivePictureFinder {
  private asked = new Set<string>();
  private pending: Array<Promise<void>> = [];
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
      this.pending.push(this.find(key, want.subject));
    }
  }

  /** Every lookup asked so far, done (for tests; the planner never waits on them). */
  async settled(): Promise<void> {
    await Promise.all(this.pending);
  }

  private async find(key: string, subject: string): Promise<void> {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      redirects: '1',
      titles: subject,
      prop: 'pageimages|description',
      piprop: 'thumbnail|name',
      pithumbsize: THUMB_WIDTH,
      pilicense: 'free',
    });
    try {
      const response = await this.fetcher(`${WIKIPEDIA_API}?${params}`, {
        headers: wikimediaHeaders(),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return;
      const picture = readPreviewPicture(await response.json());
      if (picture) this.onPicture(key, picture);
    } catch {
      // A preview picture is never worth an error.
    }
  }
}
