/**
 * The slides as they are written (Kevin, Dec 2): "while it's loading... should
 * show miniatures of the slides as they build it."
 *
 * The planner writes its reply in one pass and the deck comes in a
 * `yawp-slides` block near the end. Read the reply as it streams, and each
 * time one more slide's JSON closes, check that slide on its own and hand it
 * on, so the loading screen can draw it small.
 *
 * What is shown is a preview: the finished deck is still read whole from the
 * finished reply, repaired if it needs to be, and its pictures added there.
 *
 * Fed the whole text so far each time (it only ever grows within one model
 * call), the reader keeps its place and reads each character once. Text that
 * is shorter than before is a new call (a tool round, a retry): it starts over.
 */
import { SLIDE_DECK_FENCE, validateSlideDeck, type Slide } from './slide-deck';

export type DeckHeader = Record<string, unknown> & { title: string };
export type StreamedSlide = { index: number; slide: Slide; deck: DeckHeader };

const SLIDES_KEY = /"slides"\s*:\s*\[/;

export class SlideStream {
  private seen = 0;
  private fenceAt = -1;
  private header: DeckHeader | null = null;
  private pos = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private objectStart = -1;
  private done = false;
  private index = 0;

  /** The slides that closed since the last call, each checked on its own. */
  read(text: string): StreamedSlide[] {
    if (text.length < this.seen) this.reset();
    this.seen = text.length;
    if (this.done) return [];

    if (this.fenceAt < 0) {
      const at = text.indexOf('```' + SLIDE_DECK_FENCE);
      if (at < 0) return [];
      this.fenceAt = at;
    }
    if (!this.header) {
      const body = text.slice(this.fenceAt);
      const open = body.indexOf('{');
      const key = SLIDES_KEY.exec(body);
      if (open < 0 || !key) return [];
      this.header = readHeader(body.slice(open, key.index));
      this.pos = this.fenceAt + key.index + key[0].length;
    }

    const out: StreamedSlide[] = [];
    for (; this.pos < text.length; this.pos++) {
      const c = text[this.pos];
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (c === '\\') this.escaped = true;
        else if (c === '"') this.inString = false;
        continue;
      }
      if (c === '"') {
        this.inString = true;
      } else if (c === '{' || c === '[') {
        if (this.depth === 0 && c === '{') this.objectStart = this.pos;
        this.depth += 1;
      } else if (c === '}' || c === ']') {
        if (this.depth === 0) {
          // The end of the slides list.
          this.done = true;
          this.pos += 1;
          break;
        }
        this.depth -= 1;
        if (this.depth === 0 && c === '}' && this.objectStart >= 0) {
          const slide = checkedSlide(this.header, text.slice(this.objectStart, this.pos + 1));
          if (slide) out.push({ index: this.index, slide, deck: this.header });
          // A slide that fails on its own is left out of the preview, and the
          // ones after it still take their places.
          this.index += 1;
          this.objectStart = -1;
        }
      }
    }
    return out;
  }

  private reset() {
    this.seen = 0;
    this.fenceAt = -1;
    this.header = null;
    this.pos = 0;
    this.depth = 0;
    this.inString = false;
    this.escaped = false;
    this.objectStart = -1;
    this.done = false;
    this.index = 0;
  }
}

/** The deck's own fields, written before its slides: its title, art, accent. */
function readHeader(text: string): DeckHeader {
  const body = text.trim().replace(/,\s*$/, '');
  let fields: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(body === '{' ? '{}' : `${body}}`);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fields = parsed as Record<string, unknown>;
  } catch {
    fields = {};
  }
  const title = typeof fields.title === 'string' && fields.title.trim() ? fields.title : 'Slides';
  return { ...fields, title };
}

/** One slide, read as a deck of one so it passes the same checks a deck does. */
function checkedSlide(header: DeckHeader, json: string): Slide | null {
  const head = JSON.stringify(header).slice(0, -1);
  const result = validateSlideDeck(`${head},"slides":[${json}]}`);
  return result.ok ? (result.deck.slides[0] ?? null) : null;
}
