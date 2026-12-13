import { describe, expect, it } from 'bun:test';
import { withFictionalPlaces, withoutFlaggedPins } from './map-pins';

const deck = (places: unknown[]) => `# L\n\n\`\`\`yawp-slides\n${JSON.stringify({ title: 'T', slides: [{ layout: 'map', title: 'Where', places, speakerNotes: 'n', minutes: 2 }] }, null, 2)}\n\`\`\``;
const placesOf = (reply: string) => JSON.parse(/```yawp-slides\n([\s\S]*?)```/.exec(reply)![1]!).slides[0].places as Array<Record<string, string>>;

describe('map pins (G3; Dec 1: East Egg at "Kings Point", Umuofia at Enugu, San Francisco "the nearest city")', () => {
  it('puts fictional places at their real stand-ins, labeled with their own names', () => {
    const out = withFictionalPlaces(deck([
      { name: 'Kings Point', where: 'New York', label: 'East Egg', note: "The Buchanans' mansion" },
      { name: 'Great Neck', where: 'New York', label: 'West Egg', note: "Nick's cottage" },
      { name: 'Enugu', where: 'Nigeria', label: 'Umuofia', note: 'Near Umuofia' },
    ]));
    const places = placesOf(out);
    expect(places[0]).toMatchObject({ name: 'Port Washington', where: 'New York', label: 'East Egg', note: "The Buchanans' mansion" });
    expect(places[1]).toMatchObject({ name: 'Great Neck', label: 'West Egg' });
    expect(places[2]).toMatchObject({ name: 'Onitsha', label: 'Umuofia' });
  });

  it('takes a flagged pin off the map, keeping two or more', () => {
    const reply = deck([
      { name: 'Salinas', where: 'California', note: 'The valley where the novel is set' },
      { name: 'Soledad', where: 'California', note: 'The town near the ranch' },
      { name: 'San Francisco', where: 'California', note: 'The nearest city' },
    ]);
    const { reply: out, removed } = withoutFlaggedPins(reply, ['"name": "San Francisco", "where": "California", "note": "The nearest city"']);
    expect(removed).toEqual(['San Francisco']);
    expect(placesOf(out).map((p) => p.name)).toEqual(['Salinas', 'Soledad']);
  });

  it('never leaves fewer than two pins, and leaves a map nothing flagged', () => {
    const two = deck([{ name: 'Salinas', where: 'California' }, { name: 'San Francisco', where: 'California', note: 'The nearest city' }]);
    expect(withoutFlaggedPins(two, ['San Francisco is not the nearest city']).reply).toBe(two);
    expect(withoutFlaggedPins(two, ['The Depression began in 1929']).reply).toBe(two);
  });
});

it('reads the note too: a city pinned for a fictional village moves to its stand-in (N5x, Dec 1)', () => {
  const out = withFictionalPlaces(deck([
    { name: 'Nigeria', where: 'Nigeria', note: 'Where Umuofia is set' },
    { name: 'Enugu', where: 'Nigeria', label: 'Igboland', note: "The novel's fictional village of Umuofia" },
  ]));
  expect(placesOf(out)[1]).toMatchObject({ name: 'Onitsha', label: 'Umuofia', note: "The novel's fictional village of Umuofia" });
});

it('a country-wide pin stays, whatever its note says', () => {
  const out = withFictionalPlaces(deck([{ name: 'Nigeria', where: 'Nigeria', note: 'Where Umuofia is set' }, { name: 'Onitsha', where: 'Nigeria' }]));
  expect(placesOf(out)[0]).toMatchObject({ name: 'Nigeria' });
});
