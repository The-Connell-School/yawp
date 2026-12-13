/**
 * Map pins, fixed in code (G3; Dec 1 verification round). The fact check now
 * finds wrong pins, and lists them; the pins stayed on the map: East Egg at
 * "Kings Point" (which the map data places in Florida), Umuofia at Enugu, San
 * Francisco as "the nearest city". Two fixes:
 *
 * - A fictional place a lesson pins is put at the real place it stands for,
 *   from a short table, with its own name as the label.
 * - A pin the fact check flags leaves the map: no pin is better than a wrong
 *   one. A map keeps at least two pins; with fewer, the pin stays and the
 *   teacher's note says why.
 */
type Place = { name?: unknown; where?: unknown; label?: unknown; note?: unknown };

/** Fictional places and the real places on the map data they stand for. */
const FICTIONAL: Array<{ test: RegExp; label: string; name: string; where: string; note?: string }> = [
  { test: /\bwest egg\b/i, label: 'West Egg', name: 'Great Neck', where: 'New York' },
  { test: /\beast egg\b/i, label: 'East Egg', name: 'Port Washington', where: 'New York' },
  { test: /\bumuofia\b/i, label: 'Umuofia', name: 'Onitsha', where: 'Nigeria', note: 'Umuofia is a fictional village; Achebe set it in the Igbo country near here.' },
];

const DECK = /```yawp-slides\n([\s\S]*?)```/;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const flat = (value: string) => value.replace(/\\"/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

function withMaps(reply: string, change: (places: Place[]) => Place[] | null): string {
  const match = DECK.exec(reply);
  if (!match) return reply;
  let deck: { slides?: Array<{ layout?: unknown; places?: Place[] }> };
  try {
    deck = JSON.parse(match[1]!);
  } catch {
    return reply;
  }
  let changed = false;
  for (const slide of deck.slides ?? []) {
    if (slide.layout !== 'map' || !Array.isArray(slide.places)) continue;
    const next = change(slide.places);
    if (next) {
      slide.places = next;
      changed = true;
    }
  }
  return changed ? reply.replace(match[0], `\`\`\`yawp-slides\n${JSON.stringify(deck, null, 2)}\n\`\`\``) : reply;
}

/** Fictional places at their real stand-ins, labeled with their own names. */
export function withFictionalPlaces(reply: string): string {
  return withMaps(reply, (places) => {
    let changed = false;
    const next = places.map((place) => {
      // The note counts too (Things Fall Apart, Dec 1: "Enugu", labeled "Igboland", noted "the novel's fictional village of Umuofia").
      // A country-wide pin stays, whatever its note says.
      if (text(place.name) && text(place.name) === text(place.where)) return place;
      const said = `${text(place.name)} ${text(place.label)} ${text(place.note)}`;
      const known = FICTIONAL.find((entry) => entry.test.test(said));
      if (!known || (text(place.name) === known.name && text(place.label) === known.label)) return place;
      changed = true;
      return { ...place, name: known.name, where: known.where, label: known.label, ...(known.note && !text(place.note) ? { note: known.note } : {}) };
    });
    return changed ? next : null;
  });
}

/** A pin the fact check flagged leaves the map, when two or more pins remain. */
export function withoutFlaggedPins(reply: string, flagged: string[]): { reply: string; removed: string[] } {
  const removed: string[] = [];
  const wrongs = flagged.map(flat).filter((wrong) => wrong.length >= 4);
  if (!wrongs.length) return { reply, removed };
  const out = withMaps(reply, (places) => {
    const keep = places.filter((place) => {
      const name = flat(text(place.name));
      const note = flat(text(place.note));
      const hit = wrongs.some((wrong) => (note.length >= 12 && (wrong.includes(note.slice(0, 40)) || note.includes(wrong))) || (name.length >= 3 && new RegExp(`(?:^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^a-z]|$)`).test(wrong)));
      return !hit;
    });
    if (keep.length === places.length || keep.length < 2) return null;
    for (const place of places) if (!keep.includes(place)) removed.push(text(place.label) || text(place.name));
    return keep;
  });
  return { reply: out, removed };
}
