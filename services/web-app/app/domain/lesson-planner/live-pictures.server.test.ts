import { describe, expect, test } from 'bun:test';
import { LivePictureFinder, readPreviewPicture } from './live-pictures.server';

const page = (over: Record<string, unknown> = {}) => ({
  query: {
    pages: {
      '1': {
        title: 'Prometheus',
        description: 'Titan of Greek mythology',
        pageimage: 'Heinrich_fueger_1817_prometheus_brings_fire_to_mankind.jpg',
        thumbnail: { source: 'https://upload.wikimedia.org/p.jpg', width: 480, height: 600 },
        ...over,
      },
    },
  },
});

describe('readPreviewPicture', () => {
  test('the article’s free lead picture, small enough for a miniature', () => {
    expect(readPreviewPicture(page())).toEqual({
      url: 'https://upload.wikimedia.org/p.jpg',
      width: 480,
      height: 600,
      title: 'Prometheus',
    });
  });

  test('no picture is better than a wrong one: maps, logos and drawings of data', () => {
    expect(readPreviewPicture(page({ pageimage: 'Greece_location_map.svg' }))).toBeNull();
    expect(readPreviewPicture(page({ pageimage: 'Company_logo.png' }))).toBeNull();
  });

  test('pictures only a teacher may choose never appear on their own', () => {
    expect(readPreviewPicture(page({ title: 'Auschwitz concentration camp', pageimage: 'Gate.jpg' }))).toBeNull();
    expect(readPreviewPicture(page({ description: 'massacre in 1919' }))).toBeNull();
  });

  test('an article without a picture, or a missing one, has none', () => {
    expect(readPreviewPicture(page({ thumbnail: undefined }))).toBeNull();
    expect(readPreviewPicture({ query: { pages: { '-1': { title: 'Nope', missing: '' } } } })).toBeNull();
    expect(readPreviewPicture(null)).toBeNull();
  });
});

describe('LivePictureFinder', () => {
  test('asks once per subject, for at most twelve, and hands on what it finds', async () => {
    const asked: string[] = [];
    const fetcher = (async (url: string) => {
      asked.push(new URL(url).searchParams.get('titles')!);
      return new Response(JSON.stringify(page()));
    }) as unknown as typeof fetch;
    const got: Array<{ key: string; url: string }> = [];
    const finder = new LivePictureFinder({ fetcher, onPicture: (key, picture) => got.push({ key, url: picture.url }) });
    const slide = { layout: 'notes', title: 'Fire', wants: { subject: 'Prometheus' } } as never;
    finder.slide(slide);
    finder.slide(slide);
    for (let i = 0; i < 20; i += 1) finder.slide({ layout: 'notes', title: `S${i}`, wants: { subject: `Subject ${i}` } } as never);
    await finder.settled();
    expect(asked.filter((title) => title === 'Prometheus')).toHaveLength(1);
    expect(asked).toHaveLength(12);
    expect(got[0]).toEqual({ key: 'prometheus', url: 'https://upload.wikimedia.org/p.jpg' });
  });

  test('a lookup that fails is quietly skipped', async () => {
    const fetcher = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const got: string[] = [];
    const finder = new LivePictureFinder({ fetcher, onPicture: (key) => got.push(key) });
    finder.slide({ layout: 'notes', title: 'Fire', wants: { subject: 'Prometheus' } } as never);
    await finder.settled();
    expect(got).toEqual([]);
  });
});
